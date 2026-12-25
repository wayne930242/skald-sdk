import type { CompiledFormula, FormulaValue } from "./types";

/**
 * Totals over a List's rows (`=SUM([List.gear.weight])`). A character formula that reads a List
 * column needs the rows, and the row formulas behind that column, in the same evaluation.
 */

/** Where a card keeps the hand-set value of one row's derived field. */
export function buildListRowDerivedOverrideKey(listFieldId: string, entryId: string, fieldId: string): string {
  return `list:${listFieldId}:${entryId}:${fieldId}`;
}

type Row = Record<string, FormulaValue | undefined>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFormulaValue = (value: unknown): value is FormulaValue =>
  typeof value === "number" || typeof value === "string" || typeof value === "boolean";

/**
 * The programs one evaluation of the character needs, and the List rows they read: the
 * character-scope programs, plus the row programs whose results a total adds up. `lists` is absent
 * when nothing reads a List, so an artifact without totals evaluates as before.
 * `rowDefaults` gives each List's row input defaults, for a row saved before a column existed.
 */
export function characterEvaluationInputs(
  programs: readonly CompiledFormula[],
  data: Readonly<Record<string, unknown>>,
  rowDefaults?: (listFieldId: string) => Readonly<Record<string, unknown>> | undefined,
): { programs: CompiledFormula[]; lists?: Record<string, Row[]> } {
  const needed = programs.filter((program) => program.location.scope === "character");
  const rowPrograms = programs.filter((program) => program.location.scope === "list-row" && program.kind === "derived");
  const listIds = new Set<string>();
  // `needed` grows while it is walked: a row program may read another column of its row
  for (const program of needed) {
    for (const { scope, listFieldId, fieldId } of program.dependencies) {
      const list = scope === "list" ? listFieldId : scope === "row" ? program.location.listFieldId : undefined;
      if (list === undefined) continue;
      listIds.add(list);
      const source = rowPrograms.find((row) => row.location.listFieldId === list && row.targetFieldId === fieldId);
      if (source && !needed.includes(source)) needed.push(source);
    }
  }
  if (listIds.size === 0) return { programs: needed };

  const lists: Record<string, Row[]> = {};
  for (const listFieldId of listIds) {
    const entries = Object.hasOwn(data, listFieldId) ? data[listFieldId] : undefined;
    const defaults = rowDefaults?.(listFieldId) ?? {};
    lists[listFieldId] = (Array.isArray(entries) ? entries : []).filter(isObject)
      // The sheet shows no row without an ID
      .filter(({ id }) => typeof id === "string").map((entry) => {
      const row: Row = {};
      for (const [key, value] of [...Object.entries(defaults), ...Object.entries(entry)]) {
        if (isFormulaValue(value)) row[key] = value;
        // An emptied input is empty, not its default
        else if (value === null) delete row[key];
      }
      return row;
    });
  }
  return { programs: needed, lists };
}
