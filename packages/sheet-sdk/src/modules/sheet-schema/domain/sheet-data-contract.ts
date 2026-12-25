import type { Schema } from "@skald/types/schema";
import { listRowContract } from "./list-row-contracts";

/**
 * The data contract of a Template Version's schema: which keys a Character's `data` holds, the
 * JSON each takes, and which ones a formula derives. Read from the schema alone, for any System
 * and version, so a caller (an agent, an importer) can read and write a sheet without knowing its
 * System. `describeSheetData` lists it; `checkSheetDataPatch` checks a patch against it.
 */

export interface SheetOption {
  readonly value: string;
  readonly label?: string;
}

export type JsonShape = "object" | "array" | "string" | "number" | "boolean";

export type SheetValue =
  /** `options` with `closed` limits the value to one of them ("" and null clear it). */
  | { readonly kind: "string"; readonly options?: readonly SheetOption[]; readonly closed?: boolean }
  | { readonly kind: "number"; readonly min?: number; readonly max?: number }
  | { readonly kind: "boolean" }
  | { readonly kind: "string-list"; readonly options?: readonly SheetOption[] }
  /** An array of entries, each an object with a unique string `id`. An `open` entry takes other keys too. */
  | { readonly kind: "list"; readonly entry: readonly SheetSlot[]; readonly open: boolean }
  /** An object merged member by member. An `open` object takes other members too. */
  | { readonly kind: "object"; readonly members: readonly SheetSlot[]; readonly open: boolean }
  /** Computed by a formula; never written. */
  | { readonly kind: "derived"; readonly formula?: string }
  /** A System renderer's own JSON; only its shape (from its default) is known. */
  | { readonly kind: "json"; readonly shape?: JsonShape };

/** One key of the data (or of an entry or object), with the schema field it comes from. */
export interface SheetSlot {
  readonly key: string;
  readonly fieldId: string;
  readonly fieldType: string;
  readonly value: SheetValue;
  readonly label?: string;
  readonly description?: string;
  readonly defaultValue?: unknown;
  /** The sheet does not show the field; its value still counts (a formula input, a handler's state). */
  readonly hidden?: boolean;
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const str = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

function shapeOf(value: unknown): JsonShape | "null" {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  const type = typeof value;
  return type === "string" || type === "number" || type === "boolean" ? type : "object";
}

/** Fields that only display; they hold no data of their own. */
const DISPLAY_TYPES = new Set(["divider", "heading", "stat-list", "macro-trigger-button", "action-button", "fate-reset-button"]);

function optionsOf(raw: unknown, valueKey: "value" | "id"): SheetOption[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const options = raw.flatMap((option) => {
    if (!isObject(option)) return [];
    const value = str(option[valueKey]);
    if (value === undefined) return [];
    const label = str(option.label);
    return [label === undefined ? { value } : { value, label }];
  });
  return options.length > 0 ? options : undefined;
}

/** The value of one field (or one row field) stored under its own id. */
function ownValue(field: JsonObject): SheetValue | null {
  const type = str(field.type) ?? "";
  if (DISPLAY_TYPES.has(type)) return null;
  switch (type) {
    case "text":
    case "image":
      return { kind: "string" };
    case "select": {
      const options = optionsOf(field.options, "value");
      if (field.multiple === true) return options ? { kind: "string-list", options } : { kind: "string-list" };
      if (!options) return { kind: "string" };
      return field.allowCustom === true ? { kind: "string", options } : { kind: "string", options, closed: true };
    }
    case "multi-select": {
      const options = optionsOf(field.options, "id");
      return options ? { kind: "string-list", options } : { kind: "string-list" };
    }
    case "number": {
      const min = num(field.min);
      const max = num(field.max);
      return { kind: "number", ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
    }
    case "fate-refresh":
      return { kind: "number" };
    case "toggle":
    case "checkbox":
      return { kind: "boolean" };
    case "computed": {
      const formula = str(field.formula);
      return formula === undefined ? { kind: "derived" } : { kind: "derived", formula };
    }
    case "list":
      return { kind: "list", entry: rowSlots(field), open: false };
    case "object":
      return objectValue(field.defaultValue);
    default: {
      // coc-skill-list and the other System renderers keep their own JSON.
      const rows = listRowContract(field);
      if (rows) {
        const entry = [...rows.rows].map(([key, row]): SheetSlot => ({
          key,
          fieldId: key,
          fieldType: row.computed ? "computed" : (row.valueType ?? "json"),
          value: row.computed ? { kind: "derived" } : row.valueType ? ({ kind: row.valueType } as SheetValue) : { kind: "json" },
        }));
        return { kind: "list", entry, open: true };
      }
      const shape = field.defaultValue === undefined ? "null" : shapeOf(field.defaultValue);
      return shape === "null" ? { kind: "json" } : { kind: "json", shape };
    }
  }
}

/** An `object` field: members typed by its default, an id list, or any object. */
function objectValue(defaults: unknown): SheetValue {
  if (Array.isArray(defaults) && defaults.every((id) => typeof id === "string")) return { kind: "string-list" };
  if (!isObject(defaults) || Object.keys(defaults).length === 0) return { kind: "json", shape: "object" };
  const members = Object.entries(defaults).map(([key, value]): SheetSlot => {
    const shape = shapeOf(value);
    const member: SheetValue = shape === "string" || shape === "number" || shape === "boolean"
      ? { kind: shape }
      : shape === "null" ? { kind: "json" } : { kind: "json", shape };
    return { key, fieldId: key, fieldType: "object-member", value: member, defaultValue: value };
  });
  return { kind: "object", members, open: false };
}

function rowSlots(list: JsonObject): SheetSlot[] {
  const template = isObject(list.rowTemplate) ? list.rowTemplate : {};
  const children = Array.isArray(template.children) ? template.children.filter(isObject) : [];
  const slots: SheetSlot[] = [{ key: "id", fieldId: "id", fieldType: "id", value: { kind: "string" } }];
  for (const child of children) {
    const id = str(child.id);
    const value = id === undefined ? null : ownValue(child);
    if (id === undefined || value === null || id === "id") continue;
    slots.push(slotOf(id, child, value));
  }
  return slots;
}

function slotOf(key: string, field: JsonObject, value: SheetValue): SheetSlot {
  const label = str(field.label);
  const description = str(field.description);
  return {
    key,
    fieldId: str(field.id) ?? key,
    fieldType: str(field.type) ?? "unknown",
    value,
    ...(label === undefined ? {} : { label }),
    ...(description === undefined ? {} : { description }),
    ...(field.defaultValue === undefined || value.kind === "list" || value.kind === "object" ? {} : { defaultValue: field.defaultValue }),
    ...(field.hidden === true ? { hidden: true } : {}),
  };
}

/** Where a field stores data: dotted paths with their value. */
function storedPaths(field: JsonObject): { path: string; slot: SheetSlot }[] {
  const id = str(field.id);
  if (id === undefined) return [];
  const type = str(field.type);
  if (type === "resource") {
    // The current value lives at `current` (default `<id>.current`); max and start are derived.
    const path = str(field.current) || `${id}.current`;
    return [{ path, slot: slotOf(path.split(".").at(-1)!, field, { kind: "number" }) }];
  }
  if (type === "checkbox-track") {
    const path = str(field.valuePath) || id;
    return [{ path, slot: slotOf(path.split(".").at(-1)!, field, { kind: "number" }) }];
  }
  if (type === "conditions") {
    // Each item's checked state is a boolean under the item's id.
    const items = Array.isArray(field.items) ? field.items.filter(isObject) : [];
    return items.flatMap((item) => {
      const itemId = str(item.id);
      if (itemId === undefined) return [];
      const label = str(item.label);
      const description = str(item.description);
      return [{ path: itemId, slot: {
        key: itemId, fieldId: id, fieldType: "conditions", value: { kind: "boolean" },
        ...(label === undefined ? {} : { label }), ...(description === undefined ? {} : { description }),
      } satisfies SheetSlot }];
    });
  }
  const value = ownValue(field);
  return value === null ? [] : [{ path: id, slot: slotOf(id, field, value) }];
}

type PathNode = { readonly leaf: SheetSlot } | { readonly branch: Map<string, PathNode> };

function place(members: Map<string, PathNode>, segments: readonly string[], slot: SheetSlot): void {
  const [head, ...rest] = segments;
  if (head === undefined || head === "") return;
  const existing = members.get(head);
  if (rest.length === 0) {
    if (existing === undefined) members.set(head, { leaf: slot });
    return;
  }
  if (existing === undefined) {
    const branch = new Map<string, PathNode>();
    members.set(head, { branch });
    place(branch, rest, slot);
  } else if ("branch" in existing) {
    place(existing.branch, rest, slot);
  }
}

function firstLeaf(members: Map<string, PathNode>): SheetSlot | undefined {
  for (const node of members.values()) {
    const leaf = "leaf" in node ? node.leaf : firstLeaf(node.branch);
    if (leaf) return leaf;
  }
  return undefined;
}

/** A branch is an object of the field that stores under it (its first leaf). */
function slotOfNode(key: string, node: PathNode): SheetSlot {
  if ("leaf" in node) return node.leaf;
  const owner = firstLeaf(node.branch);
  const members = [...node.branch].map(([childKey, child]) => slotOfNode(childKey, child));
  return {
    key,
    fieldId: owner?.fieldId ?? key,
    fieldType: owner?.fieldType ?? "object",
    value: { kind: "object", members, open: false },
  };
}

/** The top-level keys of a Character's data under `schema`, in schema order. */
export function sheetDataContract(schema: Pick<Schema, "fields"> | { fields?: unknown }): SheetSlot[] {
  const fields = isObject(schema.fields) ? Object.values(schema.fields).filter(isObject) : [];
  const root = new Map<string, PathNode>();
  for (const field of fields) {
    for (const { path, slot } of storedPaths(field)) place(root, path.split("."), slot);
  }
  return [...root].map(([key, node]) => slotOfNode(key, node));
}

// ---------------------------------------------------------------------------
// Describe
// ---------------------------------------------------------------------------

/** One path of the contract as a reader sees it, with display text already resolved. */
export interface SheetPathDescription {
  readonly path: string;
  readonly field_type: string;
  /** string, number, boolean, string[], list, object, derived or json (with its shape) */
  readonly type: string;
  readonly label?: string;
  readonly description?: string;
  readonly options?: readonly SheetOption[];
  /** Only an option's value is accepted. */
  readonly closed?: true;
  readonly min?: number;
  readonly max?: number;
  readonly formula?: string;
  readonly default?: unknown;
  readonly hidden?: true;
  /** A list's entry keys; `open` entries take other keys too. */
  readonly entry?: readonly SheetPathDescription[];
  readonly open?: true;
}

function typeName(value: SheetValue): string {
  switch (value.kind) {
    case "string-list": return "string[]";
    case "json": return value.shape ? `json ${value.shape}` : "json";
    default: return value.kind;
  }
}

function describeSlot(
  path: string,
  slot: SheetSlot,
  text: (raw: string) => string,
  sample: unknown,
): SheetPathDescription[] {
  const declared = slot.value;
  if (declared.kind === "object") {
    const members = isObject(sample) ? sample : {};
    return declared.members.flatMap((member) => describeSlot(`${path}.${member.key}`, member, text, members[member.key]));
  }
  const stored = sample === undefined ? "null" : shapeOf(sample);
  const value: SheetValue = declared.kind === "json" && !declared.shape && stored !== "null"
    ? { kind: "json", shape: stored }
    : declared;
  const options = value.kind === "string" || value.kind === "string-list" ? value.options : undefined;
  return [{
    path,
    field_type: slot.fieldType,
    type: typeName(value),
    ...(slot.label === undefined ? {} : { label: text(slot.label) }),
    ...(slot.description === undefined ? {} : { description: text(slot.description) }),
    ...(options ? { options: options.map((option) => option.label === undefined ? option : { ...option, label: text(option.label) }) } : {}),
    ...(value.kind === "string" && value.closed ? { closed: true as const } : {}),
    ...(value.kind === "number" && value.min !== undefined ? { min: value.min } : {}),
    ...(value.kind === "number" && value.max !== undefined ? { max: value.max } : {}),
    ...(value.kind === "derived" && value.formula !== undefined ? { formula: value.formula } : {}),
    ...(slot.defaultValue === undefined ? {} : { default: slot.defaultValue }),
    ...(slot.hidden ? { hidden: true as const } : {}),
    ...(value.kind === "list"
      ? {
          entry: value.entry.flatMap((child) => describeSlot(child.key, child, text, undefined)),
          ...(value.open ? { open: true as const } : {}),
        }
      : {}),
  }];
}

export interface SheetDescriptionPage {
  /** Paths that match the prefix. */
  readonly total: number;
  readonly offset: number;
  /** The offset of the next page; null on the last one. */
  readonly next_offset: number | null;
  readonly paths: readonly SheetPathDescription[];
}

/**
 * The contract's paths (dotted for object members), one page at a time. `text` resolves display
 * text (labels, descriptions, option labels; `{{i18n:key}}` markers); `pathPrefix` keeps the
 * paths that start with it.
 */
export function describeSheetData(
  contract: readonly SheetSlot[],
  options: {
    text?: (raw: string) => string;
    /** A Character's data: a renderer's JSON without a default is described by its stored shape. */
    sample?: unknown;
    pathPrefix?: string;
    offset?: number;
    limit?: number;
  } = {},
): SheetDescriptionPage {
  const text = options.text ?? ((raw: string) => raw);
  const sample = isObject(options.sample) ? options.sample : {};
  const all = contract.flatMap((slot) => describeSlot(slot.key, slot, text, sample[slot.key]));
  const prefix = options.pathPrefix ?? "";
  const matching = prefix ? all.filter((entry) => entry.path.startsWith(prefix)) : all;
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const limit = Math.max(1, Math.floor(options.limit ?? 50));
  const paths = matching.slice(offset, offset + limit);
  const next = offset + paths.length;
  return { total: matching.length, offset, next_offset: next < matching.length ? next : null, paths };
}

// ---------------------------------------------------------------------------
// Check a patch
// ---------------------------------------------------------------------------

export interface SheetDataIssue {
  /** Dotted path, with `[n]` for a list entry. */
  readonly path: string;
  /** What the path takes, or why it cannot be written. */
  readonly expected: string;
  readonly problem: "unknown" | "type" | "option" | "derived" | "entry-id";
}

function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, index) => equal(value, b[index]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]));
  }
  return false;
}

function expectedOf(value: SheetValue): string {
  switch (value.kind) {
    case "string":
      return value.closed && value.options ? `one of ${value.options.map((option) => JSON.stringify(option.value)).join(", ")}` : "string";
    case "string-list":
      return value.options ? `array of ${value.options.map((option) => JSON.stringify(option.value)).join(", ")}` : "array of strings";
    case "list":
      return `array of entries {id, ${value.entry.filter((slot) => slot.key !== "id").map((slot) => slot.key).join(", ")}}`;
    case "object":
      return `object with ${value.members.map((slot) => slot.key).join(", ")}`;
    case "derived":
      return "nothing: a formula computes it; change its inputs instead";
    case "json":
      return value.shape ? `JSON ${value.shape}` : "JSON";
    default:
      return value.kind;
  }
}

type Issues = SheetDataIssue[];

function report(issues: Issues, path: string, value: SheetValue | null, problem: SheetDataIssue["problem"], expected?: string) {
  issues.push({ path, problem, expected: expected ?? (value ? expectedOf(value) : "a key of this sheet") });
}

/**
 * Checks `patch` merged into `current` at `path`: objects member by member, anything else whole.
 * A key absent from `slots` passes when `current` already holds it (legacy data, a renderer's own state).
 */
function checkMembers(issues: Issues, path: string, slots: readonly SheetSlot[], open: boolean, patch: JsonObject, current: unknown) {
  const bySlot = new Map(slots.map((slot) => [slot.key, slot]));
  const previous = isObject(current) ? current : {};
  for (const [key, value] of Object.entries(patch)) {
    const at = path ? `${path}.${key}` : key;
    if (path === "" && key.startsWith("_")) continue;
    if (equal(value, previous[key])) continue;
    const slot = bySlot.get(key);
    if (!slot) {
      if (!open && !Object.hasOwn(previous, key)) report(issues, at, null, "unknown", unknownExpected(slots));
      continue;
    }
    checkValue(issues, at, slot.value, value, previous[key], true);
  }
}

function checkValue(issues: Issues, path: string, contract: SheetValue, value: unknown, current: unknown, merged: boolean) {
  if (equal(value, current)) return;
  const shape = shapeOf(value);
  switch (contract.kind) {
    case "derived":
      return report(issues, path, contract, "derived");
    case "string":
      if (shape === "null") return;
      if (shape !== "string") return report(issues, path, contract, "type");
      if (contract.closed && contract.options && value !== "" && !contract.options.some((option) => option.value === value)) {
        report(issues, path, contract, "option");
      }
      return;
    case "number":
      if (shape === "null" || (shape === "number" && Number.isFinite(value))) return;
      return report(issues, path, contract, "type");
    case "boolean":
      if (shape === "null" || shape === "boolean") return;
      return report(issues, path, contract, "type");
    case "string-list":
      if (shape === "null") return;
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return report(issues, path, contract, "type");
      if (contract.options && value.some((item) => !contract.options!.some((option) => option.value === item))) {
        report(issues, path, contract, "option");
      }
      return;
    case "json": {
      // Without a default to read, the stored value's shape stands for the renderer's.
      const stored = current === undefined || current === null ? undefined : shapeOf(current);
      const expected = contract.shape ?? (stored === "null" ? undefined : stored);
      if (shape === "null" || !expected || shape === expected) return;
      return report(issues, path, { kind: "json", shape: expected }, "type");
    }
    case "object":
      if (!isObject(value)) return report(issues, path, contract, "type");
      // Objects merge into the stored one (create and update alike); a replaced object would not.
      return checkMembers(issues, path, contract.members, contract.open, value, merged ? current : undefined);
    case "list":
      return checkList(issues, path, contract, value, current);
  }
}

function checkList(issues: Issues, path: string, contract: Extract<SheetValue, { kind: "list" }>, value: unknown, current: unknown) {
  if (!Array.isArray(value)) return report(issues, path, contract, "type");
  const previous = new Map<string, JsonObject>();
  if (Array.isArray(current)) {
    for (const entry of current) if (isObject(entry) && typeof entry.id === "string") previous.set(entry.id, entry);
  }
  const bySlot = new Map(contract.entry.map((slot) => [slot.key, slot]));
  const seen = new Set<string>();
  value.forEach((entry, index) => {
    const at = `${path}[${index}]`;
    if (!isObject(entry)) return report(issues, at, contract, "type");
    const id = entry.id;
    if (typeof id !== "string" || id === "" || seen.has(id)) {
      return report(issues, `${at}.id`, null, "entry-id", "a string id unique in the list (keep an existing entry's id)");
    }
    seen.add(id);
    // Entries replace whole: compare each key with the stored entry of the same id.
    const stored = previous.get(id);
    for (const [key, item] of Object.entries(entry)) {
      if (key === "id") continue;
      if (stored && Object.hasOwn(stored, key) && equal(item, stored[key])) continue;
      const slot = bySlot.get(key);
      if (!slot) {
        if (!contract.open && !(stored && Object.hasOwn(stored, key))) {
          report(issues, `${at}.${key}`, null, "unknown", unknownExpected(contract.entry));
        }
        continue;
      }
      checkValue(issues, `${at}.${key}`, slot.value, item, stored?.[key], false);
    }
  });
}

function unknownExpected(slots: readonly SheetSlot[]): string {
  const keys = slots.map((slot) => slot.key);
  if (keys.length > 12) return "a key the sheet's schema describes";
  return keys.length === 0 ? "no keys" : `one of ${keys.join(", ")}`;
}

/**
 * What is wrong with writing `patch` over `current` (the stored data) under `contract`, empty when
 * nothing is. Only what the patch changes is checked: a value equal to the stored one passes, and so
 * do keys starting with `_` (Skald's own) and keys the stored data already holds (legacy data, a
 * System renderer's state). Objects merge member by member; arrays and scalars replace whole.
 */
export function checkSheetDataPatch(
  contract: readonly SheetSlot[],
  patch: Readonly<Record<string, unknown>>,
  current: unknown,
): SheetDataIssue[] {
  const issues: Issues = [];
  checkMembers(issues, "", contract, false, { ...patch }, current);
  return issues;
}
