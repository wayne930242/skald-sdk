import { describe, expect, it } from "bun:test";
import {
  compileFormulaSet,
  evaluateFormulaLifecycle,
  FORMULA_COMPILER_VERSION,
  FORMULA_LANGUAGE,
  FORMULA_LOOKUP_CONFORMANCE_FIXTURES,
  readCompiledFormulaArtifact,
  readLookupCopy,
  resolveLookups,
  type FormulaLookupOverrides,
  type FormulaLookupTables,
  type FormulaValue,
} from "../index";

const lookups: FormulaLookupTables = {
  build: [
    { threshold: 0, value: -2 },
    { threshold: 85, value: 0 },
  ],
  title: [{ threshold: 0, value: "novice" }],
};
const lookupOverrides: FormulaLookupOverrides = {
  build: { data: "rules.build", valueType: "number" },
};

const problemsOf = (data: Record<string, unknown>, overrides = lookupOverrides) =>
  resolveLookups({ lookups, lookupOverrides: overrides }, data).issues.map((issue) => issue.problem);

describe("resolveLookups", () => {
  it("returns the template's tables untouched when nothing is overridable", () => {
    const resolved = resolveLookups({ lookups }, { rules: { build: [{ threshold: 0, value: 9 }] } });
    expect(resolved.lookups).toBe(lookups);
    expect(resolved.issues).toEqual([]);
    expect(resolveLookups({}, {}).lookups).toBeUndefined();
  });

  it("replaces an overridable table with the card's valid copy, leaving the others and the artifact alone", () => {
    const copy = [
      { threshold: 0, value: -1 },
      { threshold: 50, value: 1 },
    ];
    const resolved = resolveLookups({ lookups, lookupOverrides }, { rules: { build: copy } });
    expect(resolved.lookups).toEqual({ build: copy, title: lookups.title });
    expect(resolved.issues).toEqual([]);
    expect(lookups.build[0].value).toBe(-2);
  });

  it("keeps the template's table without a report when the card has no copy", () => {
    expect(resolveLookups({ lookups, lookupOverrides }, {}).lookups).toEqual(lookups);
    expect(problemsOf({})).toEqual([]);
    expect(problemsOf({ rules: "none" })).toEqual([]);
  });

  it("keeps the template's table and reports why for every invalid copy", () => {
    expect(problemsOf({ rules: { build: null } })).toEqual(["not_a_table"]);
    expect(problemsOf({ rules: { build: [] } })).toEqual(["not_a_table"]);
    expect(problemsOf({ rules: { build: [1, 2] } })).toEqual(["not_a_table"]);
    expect(problemsOf({ rules: { build: [{ threshold: "5", value: 1 }] } })).toEqual(["threshold"]);
    expect(problemsOf({ rules: { build: [{ threshold: Number.NaN, value: 1 }] } })).toEqual(["threshold"]);
    expect(problemsOf({ rules: { build: [{ threshold: 5, value: 1 }, { threshold: 5, value: 2 }] } })).toEqual(["threshold_order"]);
    expect(problemsOf({ rules: { build: [{ threshold: 5, value: true }] } })).toEqual(["value_type"]);
    const resolved = resolveLookups({ lookups, lookupOverrides }, { rules: { build: [] } });
    expect(resolved.lookups).toEqual(lookups);
    expect(resolved.issues[0]).toMatchObject({ lookupId: "build", data: "rules.build" });
    expect(resolved.issues[0].message).toMatch(/rules\.build/);
  });

  it("reports a declaration whose table the template does not have", () => {
    expect(problemsOf({}, { missing: { data: "rules.missing", valueType: "number" } })).toEqual(["lookup_missing"]);
  });

  it("never reads through an object's prototype", () => {
    expect(problemsOf({}, { build: { data: "__proto__.build", valueType: "number" } })).toEqual([]);
    expect(resolveLookups({ lookups, lookupOverrides: { build: { data: "constructor", valueType: "number" } } }, {}).lookups).toEqual(lookups);
  });
});

describe("readLookupCopy", () => {
  it("reads rows with ascending thresholds and values of one type", () => {
    expect(readLookupCopy([{ threshold: 1, value: "a" }, { threshold: 3, value: "b", note: "x" }], "string")).toEqual({
      entries: [{ threshold: 1, value: "a" }, { threshold: 3, value: "b" }],
    });
    expect(readLookupCopy([{ threshold: 3, value: 1 }, { threshold: 1, value: 2 }], "number")).toMatchObject({ problem: "threshold_order" });
  });
});

describe("readCompiledFormulaArtifact lookupOverrides", () => {
  const base = { language: FORMULA_LANGUAGE, compilerVersion: FORMULA_COMPILER_VERSION, programs: [], graph: { order: [], dependencies: {} }, lookups };

  it("keeps a well-formed declaration and leaves an artifact without one unchanged", () => {
    expect(readCompiledFormulaArtifact({ ...base, lookupOverrides })).toEqual({ ...base, lookupOverrides });
    expect(readCompiledFormulaArtifact(base)).toEqual(base);
  });

  it("rejects a malformed declaration", () => {
    expect(readCompiledFormulaArtifact({ ...base, lookupOverrides: { build: { data: 1, valueType: "number" } } })).toBeNull();
    expect(readCompiledFormulaArtifact({ ...base, lookupOverrides: { build: { data: "rules.build", valueType: "date" } } })).toBeNull();
    expect(readCompiledFormulaArtifact({ ...base, lookupOverrides: [] })).toBeNull();
  });
});

describe("lookup override conformance (package runtime)", () => {
  for (const fixture of FORMULA_LOOKUP_CONFORMANCE_FIXTURES) {
    it(fixture.id, () => {
      const compiled = compileFormulaSet(fixture.definitions, fixture.catalog);
      expect(compiled.success).toBe(true);
      if (!compiled.success) return;
      const resolved = resolveLookups(fixture, fixture.data);
      const character: Record<string, FormulaValue> = {};
      for (const [key, value] of Object.entries(fixture.data)) {
        if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") character[key] = value;
      }
      const result = evaluateFormulaLifecycle(
        compiled.formulas,
        compiled.graph,
        { character, lookups: resolved.lookups },
        {},
        "runtime",
      );
      expect({
        status: result.status,
        derivedValues: result.derivedValues,
        issueCategories: result.issues.map((issue) => issue.category),
        lookupIssues: resolved.issues.map(({ lookupId, problem }) => ({ lookupId, problem })),
      }).toEqual(fixture.expected);
    });
  }
});
