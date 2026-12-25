import {
  SHEET_OPTION_KINDS,
  SHEET_OPTIONS_SCHEMA,
  type SheetOptionKind,
  type SheetOptionSlot,
  type SheetOptionTarget,
} from "@skald/sheet-sdk/modules/systems";
import { isRecord } from "./values";

/** Where a declaration is malformed, as a path under `source.options`, and why. */
export interface SheetOptionsIssue {
  readonly path: readonly string[];
  readonly message: string;
}

/** Slot, field and column ids: stable keys a setup stores values under. */
export const OPTION_ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
/** The most slots a version declares. */
export const MAX_SLOTS = 64;

const COLUMN_TYPES = new Set(["number", "text", "numberOrText", "range"]);
const KINDS = new Set<string>(SHEET_OPTION_KINDS);

type Problem = { readonly path: readonly string[]; readonly message: string };

const optionalText = (value: unknown) => value === undefined || typeof value === "string";
const optionalNumber = (value: unknown) => value === undefined || (typeof value === "number" && Number.isFinite(value));

function uniqueIds(items: readonly unknown[], path: string[], what: string): Problem | null {
  const seen = new Set<string>();
  for (const [index, item] of items.entries()) {
    const id = isRecord(item) ? item.id : undefined;
    if (typeof id !== "string" || !OPTION_ID.test(id)) return { path: [...path, String(index), "id"], message: `A ${what} needs an id of letters, digits, _ or -` };
    if (seen.has(id)) return { path: [...path, String(index), "id"], message: `The ${what} id "${id}" is used more than once` };
    seen.add(id);
  }
  return null;
}

/** Why a kind's shape is malformed, or null when it reads. */
function shapeProblem(kind: SheetOptionKind, shape: unknown, path: string[]): Problem | null {
  if (!isRecord(shape)) return { path, message: "The shape must be an object" };
  switch (kind) {
    case "choice": {
      const { options } = shape;
      if (!Array.isArray(options) || options.length === 0) return { path: [...path, "options"], message: "A choice needs at least one option" };
      const values = new Set<string>();
      for (const [index, option] of options.entries()) {
        if (!isRecord(option) || typeof option.value !== "string" || option.value === "" || typeof option.label !== "string") {
          return { path: [...path, "options", String(index)], message: "An option needs a value and a label" };
        }
        if (values.has(option.value)) return { path: [...path, "options", String(index), "value"], message: `The option "${option.value}" is listed twice` };
        values.add(option.value);
      }
      return null;
    }
    case "number":
      if (!optionalNumber(shape.min) || !optionalNumber(shape.max) || !optionalNumber(shape.step) || (shape.integer !== undefined && typeof shape.integer !== "boolean")) {
        return { path, message: "min, max and step are numbers; integer is true or false" };
      }
      return typeof shape.min === "number" && typeof shape.max === "number" && shape.min > shape.max
        ? { path: [...path, "max"], message: "max is below min" }
        : null;
    case "toggle":
    case "currency":
      return null;
    case "text":
      return optionalNumber(shape.maxLength) && (shape.multiline === undefined || typeof shape.multiline === "boolean")
        ? null
        : { path, message: "maxLength is a number; multiline is true or false" };
    case "list":
      return (shape.item === "text" || shape.item === "number") && optionalNumber(shape.maxItems)
        ? null
        : { path, message: "A list's item is text or number; maxItems is a number" };
    case "table": {
      const { columns } = shape;
      if (!Array.isArray(columns) || columns.length === 0) return { path: [...path, "columns"], message: "A table needs at least one column" };
      const ids = uniqueIds(columns, [...path, "columns"], "column");
      if (ids) return ids;
      for (const [index, column] of columns.entries()) {
        const entry = column as Record<string, unknown>;
        if (typeof entry.label !== "string" || !COLUMN_TYPES.has(entry.type as string) || (entry.optional !== undefined && typeof entry.optional !== "boolean")) {
          return { path: [...path, "columns", String(index)], message: "A column needs a label and a type: number, text, numberOrText or range" };
        }
      }
      if (!optionalNumber(shape.minRows) || !optionalNumber(shape.maxRows)) return { path, message: "minRows and maxRows are numbers" };
      return null;
    }
    case "record": {
      const { fields } = shape;
      if (!Array.isArray(fields) || fields.length === 0) return { path: [...path, "fields"], message: "A record needs at least one field" };
      const ids = uniqueIds(fields, [...path, "fields"], "field");
      if (ids) return ids;
      for (const [index, field] of fields.entries()) {
        const entry = field as Record<string, unknown>;
        const at = [...path, "fields", String(index)];
        if (typeof entry.label !== "string" || !optionalText(entry.hint)) return { path: at, message: "A field needs a label" };
        if (entry.optional !== undefined && typeof entry.optional !== "boolean") return { path: [...at, "optional"], message: "optional is true or false" };
        if (!KINDS.has(entry.kind as string) || entry.kind === "record") return { path: [...at, "kind"], message: "A field is any kind but a record" };
        const nested = shapeProblem(entry.kind as SheetOptionKind, entry.shape, [...at, "shape"]);
        if (nested) return nested;
      }
      return null;
    }
  }
}

function targetProblem(target: unknown, path: string[]): Problem | null {
  if (!isRecord(target)) return { path, message: "A target is an object" };
  const keys = Object.keys(target).sort().join(",");
  const isDataPath = (value: unknown) => typeof value === "string" && /^[A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/.test(value);
  if (keys === "data" || keys === "data,encode") {
    if (!isDataPath(target.data)) return { path: [...path, "data"], message: "data is a dotted path into the card's data" };
    return target.encode === undefined || typeof target.encode === "string" ? null : { path: [...path, "encode"], message: "encode names a registered conversion" };
  }
  if (keys === "wizardVariable") return typeof target.wizardVariable === "string" && target.wizardVariable !== "" ? null : { path: [...path, "wizardVariable"], message: "wizardVariable names a wizard variable" };
  if (keys === "data,lookup") {
    return typeof target.lookup === "string" && isDataPath(target.data) ? null : { path, message: "A lookup target names a lookup table and a data path" };
  }
  return { path, message: "A target is { data, encode? }, { wizardVariable } or { lookup, data }" };
}

/**
 * Why one declared slot is malformed (its structure, not its fit to the template), or null with
 * the slot. `path` is the slot's own path.
 */
export function readSlot(raw: unknown, path: string[]): { slot: SheetOptionSlot } | { problem: Problem } {
  if (!isRecord(raw)) return { problem: { path, message: "A slot is an object" } };
  if (typeof raw.id !== "string" || !OPTION_ID.test(raw.id)) return { problem: { path: [...path, "id"], message: "A slot needs an id of letters, digits, _ or -" } };
  if (typeof raw.label !== "string" || !optionalText(raw.hint)) return { problem: { path: [...path, "label"], message: "A slot needs a label" } };
  if (!KINDS.has(raw.kind as string)) return { problem: { path: [...path, "kind"], message: `kind is one of ${SHEET_OPTION_KINDS.join(", ")}` } };
  const shape = shapeProblem(raw.kind as SheetOptionKind, raw.shape, [...path, "shape"]);
  if (shape) return { problem: shape };
  if (!Object.hasOwn(raw, "default")) return { problem: { path: [...path, "default"], message: "A slot needs a default value" } };
  if (raw.scope !== "creation" && raw.scope !== "ongoing") return { problem: { path: [...path, "scope"], message: "scope is creation or ongoing" } };
  if (!Array.isArray(raw.targets) || raw.targets.length === 0) return { problem: { path: [...path, "targets"], message: "A slot needs at least one target" } };
  for (const [index, target] of raw.targets.entries()) {
    const problem = targetProblem(target, [...path, "targets", String(index)]);
    if (problem) return { problem };
  }
  if (raw.presets !== undefined && !(isRecord(raw.presets) && typeof raw.presets.catalog === "string")) {
    return { problem: { path: [...path, "presets"], message: "presets names a catalog" } };
  }
  if (raw.editor !== undefined && typeof raw.editor !== "string") return { problem: { path: [...path, "editor"], message: "editor names a registered System editor" } };
  return { slot: raw as unknown as SheetOptionSlot };
}

/**
 * A Template Version's `source.options`, read as the runtime reads it: well-formed slots in
 * order; a malformed or repeated slot is left out and reported, never repaired. Publish refuses
 * any of them (`validateSheetOptions`), so a published version reads whole.
 */
export function readSheetOptions(raw: unknown): { slots: SheetOptionSlot[]; issues: SheetOptionsIssue[] } {
  const slots: SheetOptionSlot[] = [];
  const issues: SheetOptionsIssue[] = [];
  if (raw === undefined || raw === null) return { slots, issues };
  if (!isRecord(raw) || raw.$schema !== SHEET_OPTIONS_SCHEMA || !Array.isArray(raw.slots)) {
    return { slots, issues: [{ path: [], message: `options is { $schema: "${SHEET_OPTIONS_SCHEMA}", slots: [...] }` }] };
  }
  const seen = new Set<string>();
  raw.slots.slice(0, MAX_SLOTS).forEach((entry, index) => {
    const path = ["slots", String(index)];
    const read = readSlot(entry, path);
    if ("problem" in read || seen.has(read.slot.id)) {
      issues.push({ path, message: "problem" in read ? read.problem.message : "The slot id is used more than once" });
      return;
    }
    seen.add(read.slot.id);
    slots.push(read.slot);
  });
  return { slots, issues };
}

/** A target that writes the value (encoded when named) to a card data path. */
export type SheetOptionDataTarget = { readonly data: string; readonly encode?: string };

/** The data targets of a slot (with or without an encode); lookup copies are not among them (`encodeOptionTargets` writes both). */
export function dataTargets(slot: SheetOptionSlot): SheetOptionDataTarget[] {
  return slot.targets.filter((target: SheetOptionTarget) => "data" in target && !("lookup" in target)) as SheetOptionDataTarget[];
}
