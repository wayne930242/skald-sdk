import { describe, expect, it } from "bun:test";
import {
  characterEvaluationInputs,
  compileFormulaSet,
  evaluateFormulaLifecycle,
  type FormulaSourceDefinition,
  type FormulaValue,
} from "../index";

const columns = { item: "string", weight: "number", count: "number", load: "number", worn: "boolean" } as const;
const catalog = {
  character: { total: "number", spare: "number", limit: "number", heaviest: "number", pieces: "number", half: "number" } as const,
  rows: { gear: columns },
  lists: { gear: columns },
};
const total = (targetFieldId: string, source: string): FormulaSourceDefinition =>
  ({ id: `derived:${targetFieldId}`, kind: "derived", targetFieldId, source, location: { scope: "character" } });
const row = (targetFieldId: string, source: string): FormulaSourceDefinition =>
  ({ id: `derived:gear:${targetFieldId}`, kind: "derived", targetFieldId, source, location: { scope: "list-row", listFieldId: "gear" } });

function compile(...definitions: FormulaSourceDefinition[]) {
  const compiled = compileFormulaSet(definitions, catalog);
  if (!compiled.success) throw new Error(JSON.stringify(compiled.issues));
  return compiled;
}
function run(
  compiled: ReturnType<typeof compile>,
  gear: unknown,
  { character = {}, overrides = {}, defaults }: { character?: Record<string, FormulaValue>; overrides?: Record<string, FormulaValue>; defaults?: Record<string, unknown> } = {},
) {
  const { programs, lists } = characterEvaluationInputs(compiled.formulas, { gear }, () => defaults);
  return evaluateFormulaLifecycle(programs, compiled.graph, { character, ...(lists && { lists }) }, overrides);
}
const problems = (definition: FormulaSourceDefinition) => {
  const compiled = compileFormulaSet([definition], catalog);
  return compiled.success ? [] : compiled.issues.map(({ category }) => category);
};

describe("List totals", () => {
  it("adds a column up, passing over the rows that left it empty", () => {
    const compiled = compile(total("total", "=SUM([List.gear.weight])"));
    const gear = [{ id: "a", weight: 2 }, { id: "b", weight: null }, { id: "c" }, { id: "d", weight: 3.5 }];
    expect(run(compiled, gear).derivedValues).toEqual({ total: 5.5 });
    expect(gear).toEqual([{ id: "a", weight: 2 }, { id: "b", weight: null }, { id: "c" }, { id: "d", weight: 3.5 }]);
  });

  it("takes other functions, other arguments, and an empty List as 0", () => {
    const compiled = compile(
      total("total", "=SUM([List.gear.weight],[limit],1)"),
      total("heaviest", "=MAX([List.gear.weight])"),
      total("pieces", "=COUNT([List.gear.weight])"),
      total("half", "=AVERAGE([List.gear.weight])"),
    );
    const character = { limit: 10 };
    expect(run(compiled, [{ id: "a", weight: 2 }, { id: "b", weight: 4 }], { character }).derivedValues)
      .toEqual({ total: 17, heaviest: 4, pieces: 2, half: 3 });
    for (const none of [[], undefined, "gear"]) {
      expect(run(compiled, none, { character })).toMatchObject({ issues: [], derivedValues: { total: 11, heaviest: 0, pieces: 0, half: 0 } });
    }
  });

  it("adds up a row formula, which may read another one and a value of the character", () => {
    const compiled = compile(
      total("spare", "=[limit]-[total]"),
      total("total", "=SUM([List.gear.load])"),
      row("load", "=IF([@worn],0,[@count]*[@weight])"),
      row("count", "=IF([Character.limit]>5,2,1)"),
    );
    const result = run(compiled, [{ id: "a", weight: 3, worn: false }, { id: "b", weight: 9, worn: true }], { character: { limit: 10 } });
    expect(result.derivedValues).toEqual({ total: 6, spare: 4 });
    expect(result.issues).toEqual([]);
  });

  it("uses a row's hand-set value and the column's default", () => {
    const compiled = compile(total("total", "=SUM([List.gear.load])"), row("load", "=[@count]*[@weight]"));
    expect(run(compiled, [{ id: "a", weight: 3 }, { id: "b", weight: 4, count: 2 }], {
      defaults: { count: 1 }, overrides: { "list:gear:b:load": 5 },
    }).derivedValues).toEqual({ total: 8 });
  });

  it("passes over a row not filled in yet, and fails with one that cannot be worked out", () => {
    const compiled = compile(total("total", "=SUM([List.gear.load])"), row("load", "=12/[@count]"));
    expect(run(compiled, [{ id: "a", count: 3 }, { id: "b" }]).derivedValues).toEqual({ total: 4 });
    const failed = run(compiled, [{ id: "a", count: 3 }, { id: "b", count: 0 }]);
    expect(failed.derivedValues).toEqual({});
    expect(failed.issues).toMatchObject([{ targetFieldId: "total", category: "evaluation_error" }]);
  });

  it("fails with a row whose formula reads one that failed, in the row or on the character", () => {
    const behind = [{ id: "a", count: 2, weight: 3 }, { id: "b", count: 0, weight: 4 }];
    const inRow = compile(total("total", "=SUM([List.gear.load])"), row("weight", "=12/[@count]"), row("load", "=IF([@weight]>5,1,2)"));
    expect(run(inRow, behind)).toMatchObject({ derivedValues: {}, issues: [{ targetFieldId: "total" }] });
    const words = compile(total("total", "=SUM([List.gear.load])"), row("item", '=IF(12/[@count]>5,"x","y")'), row("load", '=IF([@item]="x",1,2)'));
    expect(run(words, behind)).toMatchObject({ derivedValues: {}, issues: [{ targetFieldId: "total" }] });
    // The row itself says what happens without a count
    const guarded = compile(total("total", "=SUM([List.gear.load])"), row("weight", "=12/[@count]"), row("load", "=IF([@count]=0,0,[@weight])"));
    expect(run(guarded, behind)).toMatchObject({ derivedValues: { total: 6 }, issues: [] });

    const onCharacter = compile(total("half", "=10/[limit]"), total("spare", "=[half]+1"), total("total", "=SUM([List.gear.load])"), row("load", "=[@weight]*[Character.spare]"));
    const failed = run(onCharacter, behind, { character: { limit: 0 } });
    expect(failed.derivedValues).toEqual({});
    expect(failed.issues.map(({ targetFieldId, category }) => [targetFieldId, category]))
      .toEqual(expect.arrayContaining([["half", "divide_by_zero"], ["spare", "reference_not_found"], ["total", "evaluation_error"]]));
    expect(failed.context.character).toEqual({ limit: 0 });
    // Nothing filled in is no failure
    expect(run(onCharacter, behind).derivedValues).toEqual({ total: 0 });
  });

  it("leaves out a row without an ID, which the sheet does not show", () => {
    expect(run(compile(total("total", "=SUM([List.gear.weight])")), [{ id: "a", weight: 2 }, { weight: 7 }]).derivedValues).toEqual({ total: 2 });
  });

  it("refuses a column outside a total, a column of words, a total in a row, and a circle", () => {
    expect(problems(total("total", "=[List.gear.weight]+1"))).toEqual(["reference_scope"]);
    expect(problems(total("total", "=ABS([List.gear.weight])"))).toEqual(["reference_scope"]);
    expect(problems(total("total", "=SUM([List.gear.item])"))).toEqual(["type_mismatch"]);
    expect(problems(total("total", "=SUM([List.gear.wieght])"))).toEqual(["reference_not_found"]);
    expect(problems(row("load", "=SUM([List.gear.weight])"))).toEqual(["reference_scope"]);
    const circle = compileFormulaSet([total("total", "=SUM([List.gear.load])"), row("load", "=[Character.total]+1")], catalog);
    expect(circle.success ? [] : circle.issues.map(({ category }) => category)).toEqual(["cycle"]);
  });
});
