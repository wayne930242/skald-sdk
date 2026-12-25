import type {
  FormulaLookupOverrideProblem,
  FormulaLookupOverrides,
} from "./lookup-overrides";
import type {
  FormulaErrorCategory,
  FormulaLookupTables,
  FormulaReferenceCatalog,
  FormulaSourceDefinition,
  FormulaValue,
} from "./types";

export interface FormulaConformanceExpectedValue {
  status: "value";
  derivedValues: Record<string, FormulaValue>;
  issueCategories: [];
}

export interface FormulaConformanceExpectedError {
  status: "error";
  derivedValues: Record<string, FormulaValue>;
  issueCategories: FormulaErrorCategory[];
}

export interface FormulaConformanceFixture {
  id: string;
  definitions: FormulaSourceDefinition[];
  catalog: FormulaReferenceCatalog;
  character: Record<string, FormulaValue | undefined>;
  derivedOverrides?: Record<string, FormulaValue>;
  expected:
    | FormulaConformanceExpectedValue
    | FormulaConformanceExpectedError;
}

const characterLocation = { scope: "character" } as const;

/**
 * Cross-runtime contract cases. Web, Bot, and backend validation must consume
 * these inputs independently and produce the same normalized result.
 */
export const FORMULA_CONFORMANCE_FIXTURES: FormulaConformanceFixture[] = [
  {
    id: "round-negative-half-away-from-zero",
    definitions: [
      {
        id: "derived.rounded",
        kind: "derived",
        targetFieldId: "rounded",
        source: "=ROUND(-1.5)",
        location: characterLocation,
      },
    ],
    catalog: { character: { rounded: "number" } },
    character: {},
    expected: {
      status: "value",
      derivedValues: { rounded: -2 },
      issueCategories: [],
    },
  },
  {
    id: "dependency-order",
    definitions: [
      {
        id: "derived.total",
        kind: "derived",
        targetFieldId: "total",
        source: "=[subtotal] + [bonus]",
        location: characterLocation,
      },
      {
        id: "derived.subtotal",
        kind: "derived",
        targetFieldId: "subtotal",
        source: "=[base] * 2",
        location: characterLocation,
      },
    ],
    catalog: {
      character: {
        base: "number",
        bonus: "number",
        subtotal: "number",
        total: "number",
      },
    },
    character: { base: 7, bonus: 3 },
    expected: {
      status: "value",
      derivedValues: { subtotal: 14, total: 17 },
      issueCategories: [],
    },
  },
  {
    id: "missing-runtime-reference-is-an-error",
    definitions: [
      {
        id: "derived.total",
        kind: "derived",
        targetFieldId: "total",
        source: "=[base] + 1",
        location: characterLocation,
      },
    ],
    catalog: { character: { base: "number", total: "number" } },
    character: {},
    expected: {
      status: "error",
      derivedValues: {},
      issueCategories: ["reference_not_found"],
    },
  },
  {
    id: "divide-by-zero-is-an-error",
    definitions: [
      {
        id: "derived.ratio",
        kind: "derived",
        targetFieldId: "ratio",
        source: "=[amount] / [divisor]",
        location: characterLocation,
      },
    ],
    catalog: {
      character: {
        amount: "number",
        divisor: "number",
        ratio: "number",
      },
    },
    character: { amount: 10, divisor: 0 },
    expected: {
      status: "error",
      derivedValues: {},
      issueCategories: ["divide_by_zero"],
    },
  },
];

export interface FormulaLookupConformanceFixture {
  id: string;
  definitions: FormulaSourceDefinition[];
  catalog: FormulaReferenceCatalog;
  /** The template's tables, as the compiled artifact carries them. */
  lookups: FormulaLookupTables;
  /** The tables an option slot may override, and where the card keeps its copy. */
  lookupOverrides: FormulaLookupOverrides;
  /** The card's whole data: formula inputs at the top, lookup copies at their paths. */
  data: Record<string, unknown>;
  expected: (FormulaConformanceExpectedValue | FormulaConformanceExpectedError) & {
    lookupIssues: Array<{ lookupId: string; problem: FormulaLookupOverrideProblem }>;
  };
}

const damageBonusDefinitions: FormulaSourceDefinition[] = [
  {
    id: "derived.damageBonus",
    kind: "derived",
    targetFieldId: "damageBonus",
    source: '=LOOKUP([strSiz], "damageBonus")',
    location: characterLocation,
  },
];
const damageBonusCatalog: FormulaReferenceCatalog = {
  character: { strSiz: "number", damageBonus: "number" },
  lookups: { damageBonus: "number" },
};
const damageBonusTable: FormulaLookupTables = {
  damageBonus: [
    { threshold: 2, value: -2 },
    { threshold: 65, value: -1 },
    { threshold: 85, value: 0 },
    { threshold: 125, value: 4 },
  ],
};
const damageBonusOverride: FormulaLookupOverrides = {
  damageBonus: { data: "tableRules.damageBonus", valueType: "number" },
};

/**
 * Lookup overrides (ADR 0004 revision, ADR 0031 W2): a card's copy of an overridable table
 * replaces the template's when it is valid; otherwise the template's table stays and the copy
 * is reported, never read as 0. Web and Bot run these through their own runtimes.
 */
export const FORMULA_LOOKUP_CONFORMANCE_FIXTURES: FormulaLookupConformanceFixture[] = [
  {
    id: "card-copy-replaces-the-template-table",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: damageBonusOverride,
    data: {
      strSiz: 130,
      tableRules: {
        damageBonus: [
          { threshold: 2, value: -1 },
          { threshold: 100, value: 2 },
          { threshold: 120, value: 6 },
        ],
      },
    },
    expected: {
      status: "value",
      derivedValues: { damageBonus: 6 },
      issueCategories: [],
      lookupIssues: [],
    },
  },
  {
    id: "no-card-copy-reads-the-template-table",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: damageBonusOverride,
    data: { strSiz: 130 },
    expected: {
      status: "value",
      derivedValues: { damageBonus: 4 },
      issueCategories: [],
      lookupIssues: [],
    },
  },
  {
    id: "unordered-card-copy-keeps-the-template-table",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: damageBonusOverride,
    data: {
      strSiz: 130,
      tableRules: {
        damageBonus: [
          { threshold: 120, value: 6 },
          { threshold: 2, value: -1 },
        ],
      },
    },
    expected: {
      status: "value",
      derivedValues: { damageBonus: 4 },
      issueCategories: [],
      lookupIssues: [{ lookupId: "damageBonus", problem: "threshold_order" }],
    },
  },
  {
    id: "card-copy-of-another-value-type-keeps-the-template-table",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: damageBonusOverride,
    data: {
      strSiz: 130,
      tableRules: { damageBonus: [{ threshold: 2, value: "+1D4" }] },
    },
    expected: {
      status: "value",
      derivedValues: { damageBonus: 4 },
      issueCategories: [],
      lookupIssues: [{ lookupId: "damageBonus", problem: "value_type" }],
    },
  },
  {
    id: "card-copy-that-is-not-a-table-keeps-the-template-table",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: damageBonusOverride,
    data: { strSiz: 130, tableRules: { damageBonus: [] } },
    expected: {
      status: "value",
      derivedValues: { damageBonus: 4 },
      issueCategories: [],
      lookupIssues: [{ lookupId: "damageBonus", problem: "not_a_table" }],
    },
  },
  {
    id: "valid-card-copy-without-a-matching-row-is-an-error-not-zero",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: damageBonusOverride,
    data: {
      strSiz: 40,
      tableRules: { damageBonus: [{ threshold: 100, value: 2 }] },
    },
    expected: {
      status: "error",
      derivedValues: {},
      issueCategories: ["lookup_not_found"],
      lookupIssues: [],
    },
  },
  {
    id: "a-table-not-declared-overridable-ignores-the-card",
    definitions: damageBonusDefinitions,
    catalog: damageBonusCatalog,
    lookups: damageBonusTable,
    lookupOverrides: {},
    data: {
      strSiz: 130,
      tableRules: { damageBonus: [{ threshold: 2, value: 9 }] },
    },
    expected: {
      status: "value",
      derivedValues: { damageBonus: 4 },
      issueCategories: [],
      lookupIssues: [],
    },
  },
];
