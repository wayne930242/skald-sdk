import type {
  CompiledFormulaArtifact,
  FormulaLookupTables,
  FormulaValueType,
} from "./types";

/**
 * A template lookup table an option slot may override (ADR 0004 revision, ADR 0031 W2): the card
 * keeps its copy at the dotted `data` path; the copy's values have the original's `valueType`.
 */
export interface FormulaLookupOverride {
  data: string;
  valueType: FormulaValueType;
}

/** Overridable tables by lookup id, as the compiled artifact declares them. */
export type FormulaLookupOverrides = Record<string, FormulaLookupOverride>;

/**
 * Why a card's copy was not used:
 * - `not_a_table`: not a non-empty list of `{ threshold, value }` rows;
 * - `threshold`: a threshold is not a finite number;
 * - `threshold_order`: thresholds do not strictly ascend;
 * - `value_type`: a value is not of the original table's type;
 * - `lookup_missing`: the artifact declares an override for a table it does not have.
 */
export type FormulaLookupOverrideProblem =
  | "not_a_table"
  | "threshold"
  | "threshold_order"
  | "value_type"
  | "lookup_missing";

export interface FormulaLookupOverrideIssue {
  lookupId: string;
  /** The card data path the copy was read from. */
  data: string;
  problem: FormulaLookupOverrideProblem;
  message: string;
}

export interface ResolvedFormulaLookups {
  /** The tables formulas read: the template's, with each valid card copy in place. */
  lookups: FormulaLookupTables | undefined;
  /** One per copy that was present but not used. */
  issues: FormulaLookupOverrideIssue[];
}

/** Keys a data path never reads: they reach an object's prototype. */
const FORBIDDEN = new Set(["__proto__", "prototype", "constructor"]);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value at a dotted path of a card's data; undefined when a step is missing. */
function readPath(data: Record<string, unknown>, path: string): unknown {
  let current: unknown = data;
  for (const part of path.split(".")) {
    if (FORBIDDEN.has(part) || !isObject(current) || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

/**
 * A lookup table copy read strictly: a non-empty list of `{ threshold, value }` rows, thresholds
 * finite and strictly ascending, every value of `valueType`. Extra keys on a row are dropped.
 */
export function readLookupCopy(
  value: unknown,
  valueType: FormulaValueType,
): { entries: FormulaLookupTables[string] } | { problem: FormulaLookupOverrideProblem; message: string } {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isObject)) {
    return { problem: "not_a_table", message: "is not a list of { threshold, value } rows" };
  }
  const entries: FormulaLookupTables[string] = [];
  for (const [index, row] of value.entries()) {
    const { threshold, value: rowValue } = row as Record<string, unknown>;
    if (typeof threshold !== "number" || !Number.isFinite(threshold)) {
      return { problem: "threshold", message: `row ${index + 1} has no numeric threshold` };
    }
    const previous = entries.at(-1);
    if (previous && threshold <= previous.threshold) {
      return { problem: "threshold_order", message: `row ${index + 1}'s threshold does not ascend` };
    }
    if (typeof rowValue !== valueType) {
      return { problem: "value_type", message: `row ${index + 1}'s value is not a ${valueType}` };
    }
    entries.push({ threshold, value: rowValue as string | number | boolean });
  }
  return { entries };
}

/**
 * The lookup tables a card's formulas read. For each table the artifact declares overridable, the
 * card's copy at the declared data path replaces the template's when it is valid
 * (`readLookupCopy`, the original's value type). An absent copy keeps the template's table
 * silently; an invalid one keeps it and is reported, so a formula never reads a broken table as 0.
 * Pure: neither the artifact nor the data changes. Web and Bot both call this.
 */
export function resolveLookups(
  artifact: Pick<CompiledFormulaArtifact, "lookups" | "lookupOverrides">,
  characterData: Record<string, unknown>,
): ResolvedFormulaLookups {
  const declared = artifact.lookupOverrides ? Object.entries(artifact.lookupOverrides) : [];
  if (declared.length === 0) return { lookups: artifact.lookups, issues: [] };
  const original = artifact.lookups ?? {};
  const lookups: FormulaLookupTables = { ...original };
  const issues: FormulaLookupOverrideIssue[] = [];
  for (const [lookupId, override] of declared) {
    if (!Object.hasOwn(original, lookupId)) {
      issues.push({
        lookupId,
        data: override.data,
        problem: "lookup_missing",
        message: `Lookup table ${lookupId} is declared overridable but the template has no such table.`,
      });
      continue;
    }
    const copy = readPath(characterData, override.data);
    if (copy === undefined) continue;
    const read = readLookupCopy(copy, override.valueType);
    if ("problem" in read) {
      issues.push({
        lookupId,
        data: override.data,
        problem: read.problem,
        message: `The card's copy of lookup table ${lookupId} at ${override.data} ${read.message}; the template's table is used.`,
      });
      continue;
    }
    lookups[lookupId] = read.entries;
  }
  return { lookups, issues };
}
