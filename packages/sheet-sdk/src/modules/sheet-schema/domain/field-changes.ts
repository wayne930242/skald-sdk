import type { FieldChange } from "@skald/types/schema";
import { fieldFormulaValueType } from "./field-formula-value-type";

/**
 * What `changes` (an `action-button`'s, or a roll's) may write: which fields, where each keeps its
 * value and which values it takes. The sheet applies changes by it and the author's check reads it.
 */

type FieldLike = Readonly<Record<string, unknown>>;

export interface FieldChangeTarget {
  /** Dotted path of the value in the character's data. */
  readonly path: string;
  readonly kind: "number" | "boolean" | "string";
}

const isObject = (value: unknown): value is FieldLike =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

/** Where a field keeps the one value a change can write; null for a field that has none (a list, a computed value). */
export function fieldChangeTarget(field: unknown): FieldChangeTarget | null {
  if (!isObject(field)) return null;
  const id = text(field.id);
  if (id === undefined) return null;
  switch (field.type) {
    case "number":
      return { path: id, kind: "number" };
    case "resource":
      return { path: text(field.current) ?? `${id}.current`, kind: "number" };
    case "checkbox-track":
      return { path: text(field.valuePath) ?? id, kind: "number" };
    case "toggle":
      return { path: id, kind: "boolean" };
    case "text":
      return { path: id, kind: "string" };
    case "select":
      return field.multiple === true ? null : { path: id, kind: "string" };
    default:
      return null;
  }
}

const OPERATIONS = ["set", "add", "spend"] as const;

/** The operation a change names; null unless it names exactly one. */
export function fieldChangeOperation(change: FieldLike | FieldChange): (typeof OPERATIONS)[number] | null {
  const named = OPERATIONS.filter((operation) => (change as FieldLike)[operation] !== undefined);
  return named.length === 1 ? named[0] : null;
}

/** Why the sheet cannot make this change, in the author's words; null when it can. */
export function fieldChangeProblem(change: unknown, fields: Readonly<Record<string, unknown>>): string | null {
  if (!isObject(change)) return "a change is an object with a field and one of set, add or spend";
  const { field: fieldId } = change;
  if (typeof fieldId !== "string") return 'a change names its field: { "field": "..." }';
  if (!Object.hasOwn(fields, fieldId)) return `"${fieldId}" is not a field in the schema`;
  const target = fieldChangeTarget(fields[fieldId]);
  if (!target) return `"${fieldId}" cannot be changed: only number, resource, checkbox-track, toggle, text and single select fields can`;
  const operation = fieldChangeOperation(change);
  if (!operation) return `the change of "${fieldId}" needs exactly one of set, add or spend`;
  if (operation !== "set" && target.kind !== "number") return `"${fieldId}" holds no number, so it only takes set`;

  const value = change[operation];
  if (isObject(value)) {
    const from = value.from;
    if (target.kind !== "number") return `"${fieldId}" holds no number, so it cannot take its value from a field`;
    if (typeof from !== "string" || !Object.hasOwn(fields, from)) return `"from" of "${fieldId}" names no field in the schema`;
    const source = fields[from];
    const readable = isObject(source) && source.type === "computed"
      ? fieldFormulaValueType(source as Parameters<typeof fieldFormulaValueType>[0]) === "number"
      : fieldChangeTarget(source)?.kind === "number";
    return readable ? null : `"${from}" holds no number for "${fieldId}" to take`;
  }
  if (typeof value !== target.kind || (typeof value === "number" && !Number.isFinite(value))) {
    return `${operation} of "${fieldId}" takes a ${target.kind}`;
  }
  if (operation === "spend" && (value as number) <= 0) return `spend of "${fieldId}" takes a number above 0`;
  const { type, options, allowCustom } = fields[fieldId] as FieldLike;
  if (type === "select" && value !== "" && allowCustom !== true && Array.isArray(options) && !options.some((option) => isObject(option) && option.value === value)) {
    return `"${value}" is not an option of "${fieldId}"`;
  }
  return null;
}
