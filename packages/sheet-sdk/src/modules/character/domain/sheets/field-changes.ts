// What a sheet's `changes` do to a character's data, as pure functions: a rest button that refills
// a resource, a roll that spends one. All or nothing, and undone only where nobody wrote since.
import { setAtPath, type CharacterData } from "@skald/dice";
import type { Field, FieldChange, FieldChangeSource } from "@skald/types/schema";
import {
  evaluateCharacterFormulaRuntime,
  fieldChangeOperation,
  fieldChangeProblem,
  fieldChangeTarget,
  type CharacterFormulaRuntime,
} from "@skald/sheet-sdk/modules/sheet-schema";
import { initialResourceValue } from "./follow-resource";
import { clampResource, resolveResourceSource } from "./resource";

type Value = number | boolean | string;

/** One field a run of changes wrote. */
export interface ChangedField {
  field: Field;
  path: string;
  before: Value;
  after: Value;
  /** What the data held before, where `before` is what the sheet showed: nothing, for a field never filled in. */
  stored: unknown;
}

export type FieldChangesOutcome =
  | { ok: true; data: CharacterData; changed: ChangedField[] }
  | { ok: false; reason: "insufficient"; field: Field; needed: number; available: number }
  /** The template asks for something the sheet cannot do, or a value it takes cannot be worked out. */
  | { ok: false; reason: "invalid"; problem: string };

export interface FieldChangesScope {
  fields: Readonly<Record<string, Field>>;
  formulaRuntime?: CharacterFormulaRuntime;
}

const finite = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

function valueAt(data: CharacterData, path: string): unknown {
  return path.split(".").reduce<unknown>(
    (node, part) => (node !== null && typeof node === "object" ? (node as CharacterData)[part] : undefined),
    data,
  );
}

/** Reads and limits values as the fields' own controls do, over one state of the character. */
function sheetReader({ formulaRuntime }: FieldChangesScope, data: CharacterData) {
  let derived: Record<string, unknown> | undefined;
  const readDerived = (id: string) =>
    (derived ??= formulaRuntime ? evaluateCharacterFormulaRuntime(formulaRuntime, data).derivedValues : {})[id];

  const limits = (field: Field): { min?: number; max?: number; start?: number } => {
    switch (field.type) {
      case "number":
        return { min: finite(field.min), max: finite(field.max) };
      case "resource":
        return { min: 0, max: resolveResourceSource(field.max, readDerived), start: resolveResourceSource(field.start, readDerived) };
      case "checkbox-track":
        return { min: 0, max: field.boxes };
      default:
        return {};
    }
  };

  return {
    readDerived,
    /** The number the sheet shows for the field in `at`, stored or not. */
    number(field: Field, path: string, at: CharacterData): number {
      const stored = finite(valueAt(at, path));
      if (stored !== undefined) return stored;
      if (field.type === "resource") return initialResourceValue(limits(field)) ?? 0;
      // A cleared input (null, "") counts as 0; one never filled in shows its default
      return valueAt(at, path) === undefined ? (finite(field.defaultValue) ?? 0) : 0;
    },
    clamp(field: Field, value: number): number {
      const { min, max } = limits(field);
      if (field.type === "resource") return clampResource(value, max);
      const capped = max === undefined ? value : Math.min(value, max);
      return min === undefined ? capped : Math.max(capped, min);
    },
    /** How much of `current` a `spend` may take: down to the field's lowest value, and never below 0. */
    available: (field: Field, current: number): number => current - Math.max(0, limits(field).min ?? 0),
  };
}

/**
 * Applies `changes` in order, all or nothing. A value taken `from` another field is the one before
 * any change. A result outside the field's limits stops at the limit; a `spend` the field cannot
 * pay refuses the whole run.
 */
export function applyFieldChanges(
  data: CharacterData,
  changes: readonly FieldChange[],
  scope: FieldChangesScope,
): FieldChangesOutcome {
  const { fields } = scope;
  if (!Array.isArray(changes)) return { ok: false, reason: "invalid", problem: "there is no list of changes" };
  const read = sheetReader(scope, data);
  const amount = (source: number | FieldChangeSource): number | undefined => {
    if (typeof source === "number") return source;
    const from = fields[source.from];
    if (from.type === "computed") return finite(read.readDerived(from.id));
    const target = fieldChangeTarget(from);
    return target ? read.number(from, target.path, data) : undefined;
  };

  let next = data;
  const changed = new Map<string, ChangedField>();
  for (const change of changes) {
    const problem = fieldChangeProblem(change, fields);
    if (problem) return { ok: false, reason: "invalid", problem };
    const field = fields[change.field];
    const { path, kind } = fieldChangeTarget(field)!;
    const operation = fieldChangeOperation(change)!;
    const wanted = change[operation]!;

    let before: Value;
    let after: Value;
    if (kind === "number") {
      let value = amount(wanted as number | FieldChangeSource);
      if (value === undefined) {
        return { ok: false, reason: "invalid", problem: `the value for "${field.id}" cannot be worked out` };
      }
      const current = read.number(field, path, next);
      if (operation === "spend") {
        // A cost below 0, taken from another field, is no gain
        value = Math.max(0, value);
        const available = read.available(field, current);
        if (value > 0 && available < value) return { ok: false, reason: "insufficient", field, needed: value, available: Math.max(0, available) };
      }
      before = current;
      after = read.clamp(field, operation === "set" ? value : operation === "add" ? current + value : current - value);
    } else {
      const stored = valueAt(next, path) ?? field.defaultValue;
      before = kind === "boolean" ? stored === true : typeof stored === "string" ? stored : "";
      after = wanted as Value;
    }
    if (after === before) continue;
    const first = changed.get(path) ?? { before, stored: valueAt(next, path) };
    next = setAtPath(next, path, after);
    changed.set(path, { field, path, before: first.before, after, stored: first.stored });
  }
  return { ok: true, data: next, changed: [...changed.values()].filter(({ before, after }) => before !== after) };
}

function withoutPath(data: CharacterData, [head, ...rest]: readonly string[]): CharacterData {
  if (rest.length > 0) return { ...data, [head]: withoutPath(data[head] as CharacterData, rest) };
  const { [head]: _removed, ...kept } = data;
  return kept;
}

/** Puts back each value that still is what the changes made it; one written since stays, and then it is not `complete`. */
export function undoFieldChanges(data: CharacterData, changed: readonly ChangedField[]): { data: CharacterData; complete: boolean } {
  const mine = changed.filter(({ path, after }) => valueAt(data, path) === after);
  return {
    data: mine.reduce((next, { path, before, stored }) => {
      if (stored !== undefined) return setAtPath(next, path, stored);
      // A host writes the top-level keys it is given, so one of those cannot be taken away again
      return path.includes(".") ? withoutPath(next, path.split(".")) : setAtPath(next, path, before);
    }, data),
    complete: mine.length === changed.length,
  };
}

/** The top-level keys of `next` that differ from `data`: what a sheet host's `updateData` writes. */
export function changedKeys(data: CharacterData, next: CharacterData): CharacterData | null {
  const entries = Object.entries(next).filter(([key, value]) => data[key] !== value);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}
