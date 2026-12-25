import type { ComponentType } from "react";
import type { HostPort, HostPortReader } from "./host-port";
import type { TableSetupOptions } from "./sheet-options";

/**
 * The system contract of table setup (ADR 0016). A table's GM picks the template, a System's rule
 * choices and house rules once; players read them from the invite link and create their character
 * in the table. The host (`modules/table-setup`) owns storage, the setup page and the landing page;
 * a System plugs in through one `TableSetupProvider`, registered in `plugins/registry.table-setup.ts`.
 *
 * Nothing here touches Supabase or the environment: this is part of the sheet SDK boundary.
 */

/** The envelope schema of `table_setups.config`. */
export const TABLE_SETUP_SCHEMA = "skald/table-setup/v1";

/** `locked`: players cannot change it in the table's wizard or rule dialogs. `default`: prefilled, changeable (D1). */
export type TableSetupPolicy = "locked" | "default";

/**
 * `creation`: only shapes a new character (an ability method); later changes leave existing cards alone.
 * `ongoing`: a rule the card keeps using (a stress model); a change offers existing cards to apply it (D5).
 */
export type TableSetupScope = "creation" | "ongoing";

/** One choice and its policy, as a provider stores it in its config. */
export interface TableSetupValue<T = unknown> {
  readonly value: T;
  readonly policy: TableSetupPolicy;
}

/** A setup's stored config (`skald/table-setup/v1`). Each part is read by its owner, never by the host. */
export interface TableSetupConfig {
  readonly schema: typeof TABLE_SETUP_SCHEMA;
  /** Provider configs, keyed by `TableSetupProvider.id`. */
  readonly system?: Readonly<Record<string, unknown>>;
  /** Wizard presets and locks of a template that declares them (ADR 0011 extension, S3). */
  readonly wizard?: TableSetupWizardSeed;
  /** Allowed content sources: ids from the provider's `listSources`. */
  readonly sources?: readonly string[];
  /** Values of the template's option slots (ADR 0031), read by the host's generic `options` provider. */
  readonly options?: TableSetupOptions;
}

/** What a wizard run starts from at this table: variable and step presets with their policies. */
export interface TableSetupWizardSeed {
  readonly variables?: Readonly<Record<string, TableSetupValue>>;
  readonly steps?: Readonly<Record<string, TableSetupStepSeed>>;
}

export interface TableSetupStepSeed {
  /** A pick step's chosen option. */
  readonly choice?: string;
  /** A generate step's allowed methods. */
  readonly methods?: readonly string[];
  readonly policy?: TableSetupPolicy;
}

/** A value a provider could not read: unknown, retired, or out of range. It is reported, never rewritten. */
export interface TableSetupIssue {
  /** Where in the provider's config, as a dotted path. */
  readonly path: string;
  /** A message key in the provider's catalog. */
  readonly messageKey: string;
}

/** One line of a setup's summary, shown on the invite page and to the GM. Keys resolve in the provider's catalog. */
export interface TableSetupItem {
  readonly id: string;
  readonly labelKey: string;
  readonly valueLabelKey: string;
  /** Interpolation values for `valueLabelKey`. */
  readonly values?: Readonly<Record<string, string | number>>;
  readonly policy: TableSetupPolicy;
  readonly scope: TableSetupScope;
}

/** A published source or a category such as D&D's device-packs (players' own packs). Never an individual private pack. */
export interface TableContentSource {
  readonly id: string;
  readonly labelKey: string;
  /** Always allowed (the System's own SRD). */
  readonly required?: boolean;
}

/** A character's `data`. */
export type TableSetupCharacterData = Record<string, unknown>;

/** One item of an apply preview: what it changes on the card. */
export interface TableSetupChange {
  readonly itemId: string;
  readonly labelKey: string;
  readonly fromLabelKey?: string;
  readonly toLabelKey: string;
  readonly policy: TableSetupPolicy;
}

/** An item the card cannot take as it is, with the reason (for example, occupied stress boxes). */
export interface TableSetupBlock {
  readonly itemId: string;
  readonly labelKey: string;
  readonly reasonKey: string;
}

export interface TableSetupApplyResult {
  readonly data: TableSetupCharacterData;
  readonly changes: readonly TableSetupChange[];
  readonly blocked: readonly TableSetupBlock[];
}

export type TableSetupPreparedApply = (data: TableSetupCharacterData, itemIds?: readonly string[]) => TableSetupApplyResult;

/** Rules on a character, loaded only where a character is created or the apply prompt opens. */
export interface TableSetupCharacterRules<C> {
  /** A template without a wizard: write the setup onto the template's default data. */
  seedBlank?(config: C, defaultData: TableSetupCharacterData): TableSetupCharacterData;
  /**
   * A new card's data as the app server is about to create it at the table, from a wizard run or
   * blank (ADR 0031): the setup written over it. Pure; the server calls it after its read of the
   * setup and before the create, so the card and the checked revision agree.
   */
  seedCreated?(config: C, data: TableSetupCharacterData): TableSetupCharacterData;
  /** A wizard run's presets and locks. */
  wizardSeed?(config: C): TableSetupWizardSeed;
  /**
   * The binding a template with versioned rules (`source.systemRules`) compiles its wizard with:
   * the System's part of the setup, bound to one Template Version. Undefined while the setup binds
   * none; the in-table wizard then offers the template's own published rules. A binding the
   * template no longer matches stops the wizard with a message; it is never converted.
   */
  versionedSetup?(config: C): unknown;
  /**
   * D5: a pure, previewable apply, item by item: each item applies whole or reports why not.
   * An empty `changes` means the card already follows the setup; the host then records the
   * revision without asking anyone.
   */
  prepareApply?(config: C, readVersion: (id: string) => Promise<TableSetupVersionedRules | null>): Promise<TableSetupPreparedApply>;
  apply?(config: C, data: TableSetupCharacterData, itemIds?: readonly string[]): TableSetupApplyResult;
}

export interface TableSetupCharacterRecipe {
  readonly id: string;
  readonly name: string;
  readonly location: "vault" | "table";
  /** The requested recipe, not the rest of the card. Absent storage is represented by null. */
  readonly recipe: unknown;
}

/** What a registered after-save hook is told: the table, and the revision the setup was just saved at. */
export interface TableSetupAfterSaveInput {
  readonly tableId: string;
  readonly revision: number;
}

/**
 * A hook's result. A failure carries a message already in the viewer's language; the host shows
 * it and the setup stays saved.
 */
export type TableSetupAfterSaveResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

export type TableSetupAfterSaveHook = (input: TableSetupAfterSaveInput) => Promise<TableSetupAfterSaveResult>;

/**
 * The versioned rules (`source.systemRules`) of the template a setup names, as its current Template
 * Version publishes them: what a System's editor binds a setup to.
 */
export interface TableSetupVersionedRules {
  readonly templateVersionId: string;
  /** `source.systemRules`, keyed by System slug; each part is read by its own System. */
  readonly rules: Readonly<Record<string, unknown>>;
}

/** What an after-save step reads and runs with: the table, the language of its labels, and the host's ports. */
export interface TableSetupStepContext {
  readonly tableId: string;
  /** `en` or `zh-TW`. */
  readonly locale: string;
  /** The host's implementation of a port the step names in `ports`. */
  readonly port: HostPortReader;
}

/** A step's answer: JSON for the caller, or why it failed (in English; the setup stays saved). */
export type TableSetupStepResult = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly message: string };

/**
 * The work an editor's after-save hook does (`registerAfterSave`), for a caller without the editor:
 * an agent through the host's table setup (ADR 0016 §after-save). The step does what the hook
 * does, through the same ports and under the same conditions; the host runs it after a save the
 * caller asks it for, and lists it with its description.
 */
export interface TableSetupAfterSaveStep {
  /** Unique within the provider: the caller names the step by it. */
  readonly id: string;
  /** For an agent with no Skald knowledge: what the step writes after a save, when, and the input `run` takes. */
  readonly description: string;
  /** The host ports the step reads; a host missing any of them leaves the step out. */
  readonly ports: readonly HostPort<unknown>[];
  /** What the step works on now: what `run` could send, and what the table holds. */
  read(context: TableSetupStepContext): Promise<TableSetupStepResult>;
  /** Runs after a save of `config` with the caller's `input` (JSON, checked by the step). */
  run(input: unknown, context: TableSetupStepContext & { readonly config: TableSetupConfig }): Promise<TableSetupStepResult>;
  /**
   * Optional: what the editor does at once, without a save (an owner removing someone's share), with
   * the caller's `input` (JSON, checked by the step). The description names its input.
   */
  runNow?(input: unknown, context: TableSetupStepContext): Promise<TableSetupStepResult>;
}

export interface TableSetupEditorProps<C> {
  /** The table this setup belongs to (ADR 0016 §after-save). */
  readonly tableId: string;
  /**
   * Registers work that follows a successful save of the setup, for content an editor keeps outside
   * the config (such as a copy to the table). The host runs the hooks in registration order, one at
   * a time; a hook's failure is shown and does not undo the save or stop the later hooks. Returns
   * the unregister function; register in an effect and unregister in its cleanup.
   */
  readonly registerAfterSave: (hook: TableSetupAfterSaveHook) => () => void;
  /**
   * Optional: how many unsaved changes this editor holds outside the config (the content its
   * after-save hook writes, such as entries picked to copy to the table). The host counts them as
   * unsaved, so its save runs even when the config did not change; report 0 once they are saved or
   * undone. When the host resets its draft it mounts the editor again, so the editor starts over.
   */
  readonly reportPending?: (items: number) => void;
  readonly config: C;
  /** Optional: the config as last saved, so the editor can mark the rows that differ from it. */
  readonly baseline?: C;
  readonly onChange: (config: C) => void;
  readonly disabled?: boolean;
  /**
   * Optional: the versioned rules of the template the draft names (the System's built-in one when it
   * names none). Absent when that template publishes none, or the host cannot read them.
   */
  readonly versionedRules?: TableSetupVersionedRules;
  /** Reads the viewer's cards of this system, in the vault or at this table, on demand. */
  readonly listCharacterRecipes?: (recipePath: readonly [string, ...string[]]) => Promise<readonly TableSetupCharacterRecipe[]>;
  /**
   * Optional (ADR 0031): the template's option values (`config.options`), for a System editor whose
   * shortcuts set several of its slots at once (Fate's recipes). Absent while the template the
   * draft names declares no option slots.
   */
  readonly templateOptions?: {
    readonly config: TableSetupOptions;
    readonly onChange: (config: TableSetupOptions) => void;
  };
}

/**
 * A System's table setup. `parse`, `summarize` and `listSources` are pure and ride the light
 * registry; the editor, the character rules and the catalog load on demand.
 */
export interface TableSetupProvider<C = unknown> {
  /** The key of this provider's part of `TableSetupConfig.system`. */
  readonly id: string;
  /**
   * A provider whose part is not `config.system[id]`: `sources`, a source editor's allowlist;
   * `options`, the host's generic provider of a template's option slots (ADR 0031).
   */
  readonly configSlot?: "sources" | "options";
  readonly protocolVersion: 1;
  readonly systemSlugs: readonly string[];
  /** Read a stored config. Unknown or retired values are omitted and reported as issues, except unrecognized D&D source ids, which are ignored. */
  parse(raw: unknown): { readonly config: C; readonly issues: readonly TableSetupIssue[] };
  summarize(config: C): readonly TableSetupItem[];
  /**
   * Optional (ADR 0031): this provider's part of an older setup, from before its items became the
   * template's option slots, as option values by slot id. The setup drawer reads such a setup as
   * holding them in `config.options` when the template declares those slots; the stored row is not
   * rewritten until the GM saves.
   */
  legacyOptions?(part: unknown): Readonly<Record<string, TableSetupValue>>;
  /** Revalidate a creation snapshot against this exact published version and the server's saved setup. */
  checkCreationRules?(config: C, published: TableSetupVersionedRules | null, data: TableSetupCharacterData): Promise<boolean>;
  listSources?(): readonly TableContentSource[];
  loadEditor(): Promise<ComponentType<TableSetupEditorProps<C>>>;
  /** Optional: the editor's after-save work as steps a caller without the editor runs (an agent). */
  loadAfterSaveSteps?(): Promise<readonly TableSetupAfterSaveStep[]>;
  loadCharacterRules(): Promise<TableSetupCharacterRules<C>>;
  loadMessages(locale: string): Promise<Record<string, unknown>>;
}

/** What a System's sheet hands the host's apply prompt: its provider and the card it shows. */
export interface TableSetupApplyPromptProps {
  readonly provider: TableSetupProvider;
  readonly data: TableSetupCharacterData;
  /**
   * Writes the card through the sheet's own update path (a whole-record updater). The updater runs
   * synchronously, before `update` returns, on the card as the sheet holds it then (Skald's
   * character runtime does); one that does not run is treated as a write that did not happen.
   */
  readonly update: (updater: (data: TableSetupCharacterData) => TableSetupCharacterData) => void;
}

/**
 * A table copy's view of its table's setup (ADR 0016 §5), given by the host around the sheet. The
 * card's `data` stays the only runtime source: this only carries the locks (D1, D2) and the D5
 * prompt. Absent (null) for a vault sheet, a sheet outside a table, or a host without one.
 */
export interface TableSetupSheetPort {
  readonly tableId: string;
  /** The table's setup; null while it has none (or before it is read). */
  readonly setup: { readonly config: TableSetupConfig; readonly revision: number } | null;
  /** The setup revision this copy last applied or set aside; null for a copy brought into the table. */
  readonly appliedRevision: number | null;
  /**
   * Whether the setup's locks bind this viewer (D2: players cannot change a locked item). False for
   * those who set the table up, its owner and approved GM assistants, on any card of the table.
   */
  readonly locksApply: boolean;
  /**
   * The host's D5 prompt: shown when the setup moved past `appliedRevision` and the provider's
   * `apply` would change the card; dismissible, never blocking. A sheet mounts it for its editors.
   */
  readonly ApplyPrompt: ComponentType<TableSetupApplyPromptProps>;
}

/** `locked`: the player cannot change it. `default`: preset, changeable. An item without one is locked (D1). */
export type WizardSetupPolicy = "locked" | "default";

/**
 * The one reading of a stored item's policy, shared by the wizard seed, the setup page, the server
 * book-lock check and the sheet catalog filter: none is `locked` (D1), an unknown one undefined.
 */
export function readSetupPolicy(policy: unknown): WizardSetupPolicy | undefined {
  if (policy === undefined) return "locked";
  return policy === "locked" || policy === "default" ? policy : undefined;
}

/**
 * The wizard variables a setup locks for the table's players (`config.wizard`, policy `locked` or none),
 * with their values. A stored config is read as it is: anything malformed locks nothing.
 */
export function lockedWizardVariables(config: TableSetupConfig | null | undefined): Record<string, unknown> {
  const variables: unknown = config?.wizard?.variables;
  if (typeof variables !== "object" || variables === null || Array.isArray(variables)) return {};
  return Object.fromEntries(
    Object.entries(variables as Record<string, unknown>).flatMap(([id, item]) =>
      typeof item === "object" && item !== null && readSetupPolicy((item as { policy?: unknown }).policy) === "locked" && "value" in item
        ? [[id, (item as { value: unknown }).value]]
        : [],
    ),
  );
}
