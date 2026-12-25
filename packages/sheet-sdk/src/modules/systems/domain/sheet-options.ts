import type { ComponentType } from "react";
import type { TableSetupConfig, TableSetupScope, TableSetupValue, TableSetupVersionedRules } from "./table-setup";

/**
 * Sheet options (ADR 0031): the data a Template Version lets a GM adjust (a lookup table, a
 * currency, a list, a number, one item of a catalog) without touching formulas or layout. The
 * version declares its slots in `source.options`; a table setup holds values for them; a card
 * gets a copy of each value at its slot's `data` targets when it is created, and later through
 * the setup's apply prompt (ADR 0016 D5). The card's data stays the only runtime source.
 *
 * Nothing here touches Supabase or the environment: this is part of the sheet SDK boundary.
 */

/** The envelope schema of `source.options`. */
export const SHEET_OPTIONS_SCHEMA = "skald/sheet-options/v1";

/** The eight kinds a slot can be; each has a generic editor (`modules/sheet-options/ui`). */
export const SHEET_OPTION_KINDS = ["choice", "number", "toggle", "text", "list", "table", "currency", "record"] as const;
export type SheetOptionKind = (typeof SHEET_OPTION_KINDS)[number];

/** Text a GM reads: literal, or with `{{i18n:key}}` tokens resolved against the System's messages, as the wizard writes it. */
export type SheetOptionText = string;

export interface SheetOptionChoice {
  readonly value: string;
  readonly label: SheetOptionText;
}

/**
 * A table column's cells: `number`, `text`, `numberOrText` (a number when it reads as one), or
 * `range` (`"5"` or `"5-9"`, whole numbers, low to high: the band a lookup row covers).
 */
export type SheetOptionColumnType = "number" | "text" | "numberOrText" | "range";

export interface SheetOptionColumn {
  readonly id: string;
  readonly label: SheetOptionText;
  readonly type: SheetOptionColumnType;
  /** The cell may be left empty (absent from the row). */
  readonly optional?: boolean;
}

/** What each kind's `shape` says about the values it takes. */
export interface SheetOptionShapes {
  readonly choice: { readonly options: readonly SheetOptionChoice[] };
  readonly number: { readonly min?: number; readonly max?: number; readonly step?: number; readonly integer?: boolean };
  readonly toggle: Readonly<Record<string, never>>;
  readonly text: { readonly maxLength?: number; readonly multiline?: boolean };
  readonly list: { readonly item: "text" | "number"; readonly maxItems?: number };
  readonly table: { readonly columns: readonly SheetOptionColumn[]; readonly minRows?: number; readonly maxRows?: number };
  readonly currency: Readonly<Record<string, never>>;
  readonly record: { readonly fields: readonly SheetOptionRecordField[] };
}

/**
 * A field of a `record` slot: any kind but another record. An `optional` field may be absent from
 * the value (a record whose other fields only some of its values use), as a table's optional column.
 */
export type SheetOptionRecordField = {
  [K in Exclude<SheetOptionKind, "record">]: {
    readonly id: string;
    readonly label: SheetOptionText;
    readonly hint?: SheetOptionText;
    readonly kind: K;
    readonly shape: SheetOptionShapes[K];
    readonly optional?: boolean;
  };
}[Exclude<SheetOptionKind, "record">];

/**
 * Where a slot's value goes:
 * - `{ data, encode? }`: a card data path (dotted). `encode` names a System's registered
 *   conversion (`<namespace>/<name>`, `plugins/registry.sheet-options.ts`) when the card keeps
 *   the value in its own shape.
 * - `{ wizardVariable }`: a preset of the in-table wizard's variable (ADR 0016 E5 rules).
 * - `{ lookup, data }`: a copy of a template lookup table kept on the card (W2, ADR 0004).
 */
export type SheetOptionTarget =
  | { readonly data: string; readonly encode?: string }
  | { readonly wizardVariable: string }
  | { readonly lookup: string; readonly data: string };

/** One adjustable item a Template Version declares. */
export type SheetOptionSlot = {
  [K in SheetOptionKind]: {
    /** Stable across versions: a setup's value is kept under it. */
    readonly id: string;
    readonly label: SheetOptionText;
    readonly hint?: SheetOptionText;
    readonly kind: K;
    readonly shape: SheetOptionShapes[K];
    /** Where the editor starts; must fit the shape. Never written to a card by itself. */
    readonly default: unknown;
    /** A System catalog (`<namespace>/<name>`) of whole values to start from before editing. */
    readonly presets?: { readonly catalog: string };
    /** As in ADR 0016: `creation` shapes a new card only; `ongoing` offers existing cards the change (D5). */
    readonly scope: TableSetupScope;
    readonly targets: readonly SheetOptionTarget[];
    /**
     * A System's own form for a value the generic kinds cannot express (`<namespace>/<name>`). It
     * must be a form; JSON is at most an advanced import and export, never the only way in.
     */
    readonly editor?: string;
  };
}[SheetOptionKind];

/** `source.options` of a Template Version. */
export interface SheetOptionsSource {
  readonly $schema: typeof SHEET_OPTIONS_SCHEMA;
  readonly slots: readonly SheetOptionSlot[];
}

/** A `currency` value: the symbol and which side of the amount it sits on. */
export interface SheetOptionCurrency {
  readonly symbol: string;
  readonly position: "prefix" | "suffix";
}

/** A `table` row: a cell per column id; an optional column may be absent. */
export type SheetOptionRow = Readonly<Record<string, string | number>>;

/**
 * The table setup's options part (`config.options`): a value and its policy per slot id. A slot
 * absent from `values` is left to the player (自選, D1). `from` only names where the values were
 * copied from (an options template, W5) for display; nothing follows it.
 */
export interface TableSetupOptions {
  readonly from?: { readonly templateId: string; readonly versionId: string; readonly name: string };
  readonly values?: Readonly<Record<string, TableSetupValue>>;
}

/** A System's conversion of a slot value into the shape its card keeps (`encode`). */
export interface SheetOptionEncoder {
  /** The kinds of slot it takes. */
  readonly kinds: readonly SheetOptionKind[];
  /** The card data paths it writes: a slot's `data` target must be one of them. */
  readonly paths: readonly string[];
  /** Pure: the value as the card stores it. */
  encode(value: unknown): unknown;
}

/** One whole value a slot can start from (a credit preset). */
export interface SheetOptionPreset {
  readonly id: string;
  readonly label: SheetOptionText;
  readonly value: unknown;
}

/** What a System's own editor of a slot (`editor`) receives. */
export interface SheetOptionEditorProps {
  readonly id: string;
  readonly slot: SheetOptionSlot;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly disabled?: boolean;
}

/**
 * Option templates (ADR 0031, W5): a GM's own set of values for a built-in template's option
 * slots (`source.optionValues`, by slot id), published like a template and loaded into a table's
 * setup draft. A System whose template keeps its rules outside the generic slots or
 * whose older setup part the slots replace (Fate) gives an adapter; any other template's values
 * are read against its `source.options` slots by the host's generic check and load.
 */

/** What can be wrong with an option template's values, at publish or when loaded. */
export const OPTION_TEMPLATE_ISSUE_CODES = [
  /** The value is not one its slot takes, or the System's resolver refuses it. */
  "option_value_invalid",
  /** The base declares no slot of this id. */
  "option_value_unknown",
  /** The named preset is not published by the template the values are read against. */
  "option_preset_missing",
  /** A preset of that id is published, but not with the content the values were made on. */
  "option_preset_changed",
  /** The template publishes no rules the System can read. */
  "option_rules_unavailable",
] as const;
export type OptionTemplateIssueCode = (typeof OPTION_TEMPLATE_ISSUE_CODES)[number];

export interface OptionTemplateIssue {
  readonly code: OptionTemplateIssueCode;
  /** Under the option template's source: `["optionValues", slotId, …]`, or `["optionValues"]` for all of it. */
  readonly path: readonly string[];
  /** A System resolver's own reason (such as `unknown-reference:wits`), for its messages. */
  readonly detail?: string;
}

/** An option template's values by slot id (`source.optionValues`). */
export type OptionTemplateValues = Readonly<Record<string, unknown>>;

/**
 * A Template Version option template values are read against: its id, `source.systemRules` by
 * System slug (`rules`), and `source.options` as published (absent when it declares none).
 */
export interface OptionTemplateVersion extends TableSetupVersionedRules {
  readonly options?: unknown;
}

export interface OptionTemplateLoadResult {
  /** The draft with the values in; the draft as given when nothing could load. */
  readonly config: TableSetupConfig;
  readonly issues: readonly OptionTemplateIssue[];
  /** The slot ids whose values went into the draft. */
  readonly loaded: readonly string[];
}

export interface OptionTemplateLoadInput {
  /** The table's setup draft. */
  readonly config: TableSetupConfig;
  /** The loaded option template version's values. */
  readonly values: OptionTemplateValues;
  /** The draft's `config.options.from` after the load: the option template version it came from. */
  readonly from: NonNullable<TableSetupOptions["from"]>;
  /** The table's template at its current version (the option template's base): where the values land. */
  readonly target: OptionTemplateVersion;
  /** `target`'s option slots, as the setup's generic provider reads them. */
  readonly slots: readonly SheetOptionSlot[];
  /**
   * The host's generic load over `slots` with `values` and `from`: each value its slot takes joins
   * `config.options.values`, keeping the policy the draft gives that slot, else `default` (it never
   * adds a lock by itself); others are issues and left out. For an adapter that only adds to it.
   */
  readonly loadValues: (config: TableSetupConfig) => OptionTemplateLoadResult;
}

/** A System's handling of option templates on its built-in template (`SheetOptionsPlugin.optionTemplates`). */
export interface OptionTemplateAdapter {
  /**
   * The slots an option template on `base` sets, labels in `locale` where they are not
   * `{{i18n:…}}` tokens. Absent: the base's `source.options` slots.
   */
  slots?(base: OptionTemplateVersion, locale: string): Promise<readonly SheetOptionSlot[]>;
  /** The publish check of the values against `base`. Absent: each value must fit its slot. */
  validate?(values: OptionTemplateValues, base: OptionTemplateVersion): Promise<readonly OptionTemplateIssue[]>;
  /** Loads the values into a table's setup draft; the GM saves the draft as any other edit. */
  load(input: OptionTemplateLoadInput): Promise<OptionTemplateLoadResult>;
}

/**
 * A plugin's sheet options code (`plugins/<family>/options/`), loaded on demand through
 * `plugins/registry.sheet-options.ts` under its namespace. Everything else about a slot is data.
 */
export interface SheetOptionsPlugin {
  readonly encoders?: Readonly<Record<string, SheetOptionEncoder>>;
  /** Preset catalogs by name, for the System the slot's template belongs to. */
  readonly catalogs?: Readonly<Record<string, (systemSlug: string) => Promise<readonly SheetOptionPreset[]>>>;
  readonly editors?: Readonly<Record<string, () => Promise<ComponentType<SheetOptionEditorProps>>>>;
  /** Option template adapters (W5) by the slug of the System whose built-in template they serve. */
  readonly optionTemplates?: Readonly<Record<string, () => Promise<OptionTemplateAdapter>>>;
}

/** Loads a namespace's plugin; undefined when none is registered. */
export type SheetOptionsPluginLoader = (namespace: string) => Promise<SheetOptionsPlugin | undefined>;

/** A `<namespace>/<name>` reference, split; null when it is not one. */
export function sheetOptionRef(ref: string): { readonly namespace: string; readonly name: string } | null {
  const match = /^([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)$/.exec(ref);
  return match ? { namespace: match[1], name: match[2] } : null;
}

/**
 * Whether a table's setup locks a slot for players: the setup sets it with policy `locked`. A
 * slot the setup leaves out is the player's own (自選). The caller applies D2 (locks bind players
 * only) through the port's `locksApply`. Display only: the server never checks a card against it.
 */
export function lockedSheetOption(config: TableSetupConfig | null | undefined, slotId: string): boolean {
  const values: unknown = config?.options?.values;
  if (typeof values !== "object" || values === null || !Object.hasOwn(values, slotId)) return false;
  const item = (values as Record<string, unknown>)[slotId];
  return typeof item === "object" && item !== null && (item as { policy?: unknown }).policy === "locked";
}
