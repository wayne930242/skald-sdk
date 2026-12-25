import {
  evaluateFormulaLifecycle,
  type FormulaLifecyclePhase,
  type FormulaLifecycleResult,
  type FormulaValue,
} from "@skald/formula";
import type { ListEntry, ListField } from "@skald/types/schema";
import {
  buildCharacterFormulaValues,
  buildListRowDerivedOverrideKey,
  evaluateCharacterFormulaRuntime,
  type CharacterFormulaRuntime,
} from "./character-runtime";
import { inputDefaultsOf, withInputDefaults } from "./input-defaults";

function primitiveValues(value: Record<string, unknown>): Record<string, FormulaValue | undefined> {
  const result: Record<string, FormulaValue | undefined> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "number" || typeof item === "string" || typeof item === "boolean") {
      result[key] = item;
    }
  }
  return result;
}

/** The List's row input defaults (its row template's `defaultValue`s), the same rule as the character's. */
export function listRowInputDefaults(list: ListField): Record<string, unknown> {
  return inputDefaultsOf(list.rowTemplate.children);
}

/** What List rows read of the character: its values with the derived ones, and its lookup tables. */
export type ListRowCharacter = Pick<FormulaLifecycleResult["context"], "character" | "lookups">;

/**
 * Work it out once for all rows drawn from the same data: a total walks every row, so doing it again
 * for each one would take time with the square of the List's length.
 */
export function listRowCharacter(runtime: CharacterFormulaRuntime, data: Record<string, unknown>): ListRowCharacter {
  const result = evaluateCharacterFormulaRuntime(runtime, data);
  return {
    character: {
      ...buildCharacterFormulaValues(withInputDefaults(data, runtime.inputDefaults), runtime.artifact.programs),
      ...result.derivedValues,
    },
    // The character's tables, with the card's valid lookup copies in place (`resolveLookups`)
    lookups: result.context.lookups,
  };
}

/**
 * The formulas of one List entry (`list-row` programs of `list`), read with the character's values
 * and derived values and the entry's own values; a row field's derived override wins as on the sheet.
 */
export function evaluateListRowFormulaRuntime(
  runtime: CharacterFormulaRuntime,
  list: ListField,
  entry: ListEntry,
  character: ListRowCharacter,
  phase: FormulaLifecyclePhase = "runtime",
): FormulaLifecycleResult {
  const programs = runtime.artifact.programs.filter(
    (program) => program.location.scope === "list-row" && program.location.listFieldId === list.id,
  );
  const formulaIds = new Set(programs.map((program) => program.formulaId));
  const overrides: Record<string, FormulaValue> = {};
  for (const field of list.rowTemplate.children) {
    const value = runtime.derivedOverrides[buildListRowDerivedOverrideKey(list.id, entry.id, field.id)];
    if (value !== undefined) overrides[field.id] = value;
  }
  return evaluateFormulaLifecycle(
    programs,
    {
      order: runtime.artifact.graph.order.filter((id) => formulaIds.has(id)),
      dependencies: runtime.artifact.graph.dependencies,
    },
    {
      ...character,
      // A row saved before a row field existed reads that field's row template default
      row: primitiveValues(withInputDefaults(entry, listRowInputDefaults(list))),
    },
    overrides,
    phase,
  );
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isListField(field: unknown): field is ListField {
  return isObject(field) && field.type === "list" && isObject(field.rowTemplate) && Array.isArray(field.rowTemplate.children);
}

/** What the sheet's formulas compute for a Character, as the sheet shows it. */
export interface CharacterDerivedValues {
  /** Character-level derived values by field id (overrides applied). */
  readonly values: Readonly<Record<string, FormulaValue>>;
  /** List entries' derived row values: list field id → entry id → row field id → value. */
  readonly rows: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, FormulaValue>>>>>>;
}

/**
 * Every value the sheet's formulas derive for `data`: the character's derived fields and each List
 * entry's derived row fields. `runtime` should carry the schema's input defaults
 * (`withSchemaInputDefaults`), as the sheet's does.
 */
export function evaluateCharacterDerivedValues(
  runtime: CharacterFormulaRuntime,
  schema: { fields: Readonly<Record<string, unknown>> },
  data: Record<string, unknown>,
): CharacterDerivedValues {
  const values = evaluateCharacterFormulaRuntime(runtime, data).derivedValues;
  const rowLists = new Set(
    runtime.artifact.programs.flatMap((program) =>
      program.location.scope === "list-row" && program.location.listFieldId ? [program.location.listFieldId] : []),
  );
  const rows: Record<string, Record<string, Record<string, FormulaValue>>> = {};
  const character = rowLists.size > 0 ? listRowCharacter(runtime, data) : { character: {} };
  for (const listId of rowLists) {
    const list = schema.fields[listId];
    const entries = data[listId];
    if (!isListField(list) || !Array.isArray(entries)) continue;
    const byEntry: Record<string, Record<string, FormulaValue>> = {};
    for (const entry of entries) {
      if (!isObject(entry) || typeof entry.id !== "string") continue;
      byEntry[entry.id] = evaluateListRowFormulaRuntime(runtime, list, entry as ListEntry, character).derivedValues;
    }
    rows[listId] = byEntry;
  }
  return { values, rows };
}
