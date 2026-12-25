import {
  SHEET_OPTIONS_SCHEMA,
  sheetOptionRef,
  type SheetOptionEncoder,
  type SheetOptionKind,
  type SheetOptionsPlugin,
  type SheetOptionsPluginLoader,
  type SheetOptionSlot,
} from "@skald/sheet-sdk/modules/systems";
import type { JsonObject, TemplateArtifactValidator, TemplateValidationIssue } from "@skald/sheet-sdk/modules/sheet-schema";
import { MAX_SLOTS, readSlot } from "../domain/read";
import { fitsSlot, isRecord } from "../domain/values";

/** The publish issue code of every option slot error (ADR 0031). */
export const OPTIONS_SLOT_INVALID = "options_slot_invalid";

/**
 * The schema field types a kind writes to without an encode. A kind without one (table,
 * currency, record) needs a System encode that claims its data path.
 */
const FIELD_TYPES: Readonly<Record<SheetOptionKind, readonly string[]>> = {
  choice: ["select", "text"],
  number: ["number", "attribute"],
  toggle: ["toggle"],
  text: ["text"],
  list: ["multi-select"],
  table: [],
  currency: [],
  record: [],
};

export interface SheetOptionsValidationContext {
  /** The plugins that register encoders, catalogs and System editors (`plugins/registry.sheet-options.ts`). */
  readonly loadPlugin: SheetOptionsPluginLoader;
}

function issue(path: string[], message: string, slotId?: string): TemplateValidationIssue {
  return {
    category: "template",
    code: OPTIONS_SLOT_INVALID,
    severity: "error",
    path,
    message,
    ...(slotId ? { details: { slotId } } : {}),
  };
}

/** The schema field types, by field id. */
function fieldTypes(schema: unknown): Map<string, string> {
  const fields = isRecord(schema) && isRecord(schema.fields) ? schema.fields : {};
  return new Map(Object.entries(fields).flatMap(([id, field]) => (isRecord(field) && typeof field.type === "string" ? [[id, field.type] as const] : [])));
}

/** The template's formula lookup tables (`formulas.lookups` with entries), by id, with their value type. */
function lookupTables(source: JsonObject): Map<string, string> {
  const formulas = isRecord(source.formulas) ? source.formulas : {};
  const raw = isRecord(formulas.lookups) ? formulas.lookups : {};
  return new Map(Object.entries(raw).flatMap(([id, table]) =>
    isRecord(table) && Array.isArray(table.entries) && typeof table.valueType === "string" ? [[id, table.valueType] as const] : []));
}

/** Whether two dotted card paths name the same key, or one lies inside the other. */
function pathsOverlap(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
}

/** The column type a lookup copy's `value` holds, by the lookup's value type. */
const COPY_COLUMN: Readonly<Record<string, string>> = { number: "number", string: "text" };

/**
 * Why a `{ lookup, data }` target cannot override (W2, ADR 0004 revision), or null. The table is
 * the template's own (not an external one), not boolean (no table cell holds one), and not
 * overridden twice; the slot is a table of exactly a required `threshold` number column and a
 * required `value` column of the lookup's type, so the copy is the lookup's own rows; the copy's
 * key is not a schema field, so it never clobbers a player's value.
 */
function lookupTargetProblem(
  slot: SheetOptionSlot,
  target: { readonly lookup: string; readonly data: string },
  path: string[],
  lookups: ReadonlyMap<string, string>,
  fields: ReadonlyMap<string, string>,
  overridden: ReadonlySet<string>,
): { path: string[]; message: string } | null {
  const valueType = lookups.get(target.lookup);
  if (valueType === undefined) return { path: [...path, "lookup"], message: `The template has no lookup table "${target.lookup}"` };
  const column = COPY_COLUMN[valueType];
  if (column === undefined) return { path: [...path, "lookup"], message: `"${target.lookup}" holds ${valueType} values, which an option table cannot hold` };
  if (overridden.has(target.lookup)) return { path: [...path, "lookup"], message: `"${target.lookup}" is already overridden by another target` };
  const columns = slot.kind === "table" ? slot.shape.columns : [];
  const fits = columns.length === 2
    && columns.some((entry) => entry.id === "threshold" && entry.type === "number" && !entry.optional)
    && columns.some((entry) => entry.id === "value" && entry.type === column && !entry.optional);
  if (!fits) return { path, message: `A lookup copy is a table of threshold (number) and value (${column}) columns` };
  const [root] = target.data.split(".");
  if (fields.has(root)) return { path: [...path, "data"], message: `"${root}" is a field of the template; a lookup copy needs a key of its own` };
  return null;
}

/**
 * ADR 0031 §發布驗證: a Template Version's `source.options` checked against the rest of the
 * source. Ids are unique; each default fits its shape; a data target names a schema field of a
 * type the kind writes, or a path its encode claims; a lookup target overrides one of the
 * template's tables with a copy of the same value type (`lookupTargetProblem`); an encode, a preset
 * catalog and a System editor are registered; no target is a wizard variable yet. Every finding is
 * `options_slot_invalid` with the path under `options`, and blocks publish.
 */
export async function validateSheetOptions(source: JsonObject, context: SheetOptionsValidationContext): Promise<TemplateValidationIssue[]> {
  const raw = source.options;
  if (raw === undefined) return [];
  if (!isRecord(raw) || raw.$schema !== SHEET_OPTIONS_SCHEMA || !Array.isArray(raw.slots)) {
    return [issue(["options"], `options is { "$schema": "${SHEET_OPTIONS_SCHEMA}", "slots": [...] }`)];
  }
  if (raw.slots.length > MAX_SLOTS) return [issue(["options", "slots"], `A version declares at most ${MAX_SLOTS} slots`)];
  const fields = fieldTypes(source.schema);
  const plugins = new Map<string, Promise<SheetOptionsPlugin | undefined>>();
  const plugin = (namespace: string) => {
    let loaded = plugins.get(namespace);
    if (!loaded) {
      loaded = context.loadPlugin(namespace).catch(() => undefined);
      plugins.set(namespace, loaded);
    }
    return loaded;
  };
  /** The plugin entry `ref` names in one of its registries, if any. */
  const entryOf = async (ref: string, kind: "encoders" | "catalogs" | "editors"): Promise<unknown> => {
    const parts = sheetOptionRef(ref);
    const entries: Readonly<Record<string, unknown>> | undefined = parts ? (await plugin(parts.namespace))?.[kind] : undefined;
    return parts && entries && Object.hasOwn(entries, parts.name) ? entries[parts.name] : undefined;
  };
  const registered = async (ref: string, kind: "catalogs" | "editors") => (await entryOf(ref, kind)) !== undefined;
  const encoderOf = async (ref: string) => (await entryOf(ref, "encoders")) as SheetOptionEncoder | undefined;

  const issues: TemplateValidationIssue[] = [];
  const seen = new Set<string>();
  const lookups = lookupTables(source);
  /** Lookup tables a target already overrides: one copy per table. */
  const overridden = new Set<string>();
  /** Lookup copies that passed their own checks, in order, for the overlap check below. */
  const copies: { slotId: string; path: string[]; data: string }[] = [];
  /** Card paths data targets write, and those their encoders claim. */
  const written: string[] = [];
  for (const [index, entry] of raw.slots.entries()) {
    const at = ["options", "slots", String(index)];
    const read = readSlot(entry, at);
    if ("problem" in read) {
      issues.push(issue(at, read.problem.message));
      continue;
    }
    const { slot } = read;
    if (seen.has(slot.id)) {
      issues.push(issue([...at, "id"], `The slot id "${slot.id}" is used more than once`, slot.id));
      continue;
    }
    seen.add(slot.id);
    if (!fitsSlot(slot, slot.default)) issues.push(issue([...at, "default"], "The default value does not fit the slot's shape", slot.id));
    if (slot.editor !== undefined && !(await registered(slot.editor, "editors"))) {
      issues.push(issue([...at, "editor"], `No System editor "${slot.editor}" is registered`, slot.id));
    }
    for (const [targetIndex, target] of slot.targets.entries()) {
      const targetPath = [...at, "targets", String(targetIndex)];
      // The table's wizard reads only its own tableSetup variables: a slot's value would never reach
      // it. Refused until the wizard reads option values.
      if ("wizardVariable" in target) {
        issues.push(issue([...targetPath, "wizardVariable"], `"${target.wizardVariable}" cannot be set from an option: the table's wizard does not read option values yet; use the wizard's own tableSetup variables`, slot.id));
        continue;
      }
      if ("lookup" in target) {
        const problem = lookupTargetProblem(slot, target, targetPath, lookups, fields, overridden);
        if (problem) issues.push(issue(problem.path, problem.message, slot.id));
        else copies.push({ slotId: slot.id, path: [...targetPath, "data"], data: target.data });
        overridden.add(target.lookup);
        continue;
      }
      written.push(target.data);
      if (target.encode !== undefined) {
        const encoder = await encoderOf(target.encode);
        if (encoder) written.push(...encoder.paths);
        if (!encoder || !encoder.kinds.includes(slot.kind)) {
          issues.push(issue([...targetPath, "encode"], encoder ? `"${target.encode}" does not take a ${slot.kind}` : `No encode "${target.encode}" is registered`, slot.id));
          continue;
        }
        if (encoder.paths.includes(target.data)) continue;
      }
      const [root, ...rest] = target.data.split(".");
      const type = fields.get(root);
      const fits = type !== undefined && (rest.length > 0 ? type === "object" : FIELD_TYPES[slot.kind].includes(type));
      if (!fits) {
        issues.push(issue([...targetPath, "data"], type === undefined
          ? `The template has no field "${root}"${target.encode ? `, and "${target.encode}" does not write "${target.data}"` : ""}`
          : `A ${slot.kind} cannot be written to a ${type} field`, slot.id));
      }
    }
    if (slot.presets && !(await registered(slot.presets.catalog, "catalogs"))) {
      issues.push(issue([...at, "presets", "catalog"], `No preset catalog "${slot.presets.catalog}" is registered`, slot.id));
    }
  }
  // A copy shares no card key with another writer, nor sits above or below one,
  // or applying one target would overwrite the other.
  copies.forEach((copy, index) => {
    const other = [...copies.slice(0, index).map((earlier) => earlier.data), ...written].find((path) => pathsOverlap(path, copy.data));
    if (other !== undefined) {
      issues.push(issue(copy.path, `"${copy.data}" overlaps "${other}", which another target writes; a lookup copy needs a key of its own`, copy.slotId));
    }
  });
  return issues;
}

/** The same check as a publish validator, registered by composition next to the wizard's. */
export class SheetOptionsArtifactValidator implements TemplateArtifactValidator {
  constructor(private readonly context: SheetOptionsValidationContext) {}

  validate(source: JsonObject): Promise<TemplateValidationIssue[]> {
    return validateSheetOptions(source, this.context);
  }
}
