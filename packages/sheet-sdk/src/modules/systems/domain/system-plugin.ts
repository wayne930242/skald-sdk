import type { SystemConfig } from "@skald/types/system";
import type { JsonObject } from "@skald/sheet-sdk/modules/sheet-schema";
import type { BuiltinLocalSystemData } from "./builtin-local-system-data";
import type { CharacterWizard } from "@skald/types/wizard";
import type { TableSetupWizardSeed } from "./table-setup";

export type SystemMessages = Record<string, unknown>;

/** Portable text fields; the owning system defines its legal wording. */
export interface SystemExportNotice {
  readonly id: string;
  readonly title: string;
  readonly [field: string]: string;
}

/** Stops a download when an entry has no known attribution. The host localizes the explanation. */
export class UnresolvedExportNotice extends Error {
  constructor(readonly entry: string, diagnostic = `No book notice could be resolved for ${entry}`) {
    super(diagnostic);
  }
}

export type SystemExportNotices = (character: Readonly<Record<string, unknown>>) => Promise<readonly SystemExportNotice[]>;

/** A catalog row of a table character that a book the table locked off prints, named in both locales. */
export interface LockedTableOption {
  readonly id: string;
  readonly name: { readonly en: string; readonly "zh-TW": string | null };
}

export interface SystemPresentation {
  readonly hue: number;
  readonly coverUrl?: string;
  readonly icon: "anchor" | "dices" | "glasses" | "wind";
}

/**
 * The tabs every new table opens with; a plugin adds the few its tables need from the start. The rest
 * start hidden and the owner switches them on in 分頁配置. Viewer capabilities still apply.
 */
export const STANDARD_SESSION_TABS = ["character", "party", "shelf", "rules", "scenario"] as const;

/** A particular roll (e.g. 4dF), or any pool of the given die (e.g. Nd6). */
export type CommonQuickDie = string | { readonly poolSides: number };

interface BuiltinSystemRegistrationBase {
  /**
   * The tabs a new table shows; optional for SDK authors: an undeclared set is `STANDARD_SESSION_TABS`.
   * It only hides: whether a table has a tab at all is never read from it.
   */
  readonly recommendedSessionTabs?: readonly string[];
  /** Played without turns (Powered by the Apocalypse): its tables have no 行動順序, not even hidden. */
  readonly turnless?: boolean;
  /** Its optional table-rules tab id, known at table creation without loading the session UI. */
  readonly sessionTabId?: string;
  /** Priority among existing chat dice/shortcuts only; never adds a new roll. */
  readonly commonQuickDice?: readonly CommonQuickDie[];
  readonly config: SystemConfig;
  readonly presentation: SystemPresentation;
  loadBuiltinData(): Promise<BuiltinLocalSystemData>;
  /** Resolve at download time; never load a book or the system's resolver on another sheet. */
  readonly loadExportNotices?: SystemExportNotices;
  skillLabel?(locale: string, label: string): string;
  /**
   * Upgrades a wizard of this System's built-in template that was published before the
   * System's current game data, so it runs on that data. Seeding replaces the game data before
   * the new Template Version publishes; until it does, or when Publish fails, the current
   * version is the earlier one. `gameData` is the System game data the same run hands the
   * engine: after a deploy and before seeding it is still the earlier data, which the earlier
   * wizard reads as it is. Resolves to `wizard` itself when it needs nothing.
   */
  backfillWizard?(wizard: CharacterWizard, gameData: Readonly<Record<string, unknown>>): Promise<CharacterWizard>;
  /** Table relations used by an organization wizard. The host passes the viewer's projection only. */
  organizationWizardRelations?(source: JsonObject, gameData: Record<string, unknown>, entities: readonly {
    id: string; kind: string; name: string | null; origin: string; hidden?: boolean; wizardPickRef?: string;
  }[], mode: "shared" | "solo", savedRun?: unknown): Promise<{ source: JsonObject; gameData: Record<string, unknown> }>;
  /**
   * The catalog rows of `data`, a new character of a table's player, from options the table's
   * locked wizard variables (`locked`, variable → value) turn off, such as a rulebook the GM
   * disabled, or that its wizard seed (`setup`, every preset with its policy) does not offer, such
   * as a creation method; empty when it keeps to them. The server checks it before it creates the character.
   */
  lockedTableOptions?(
    locked: Readonly<Record<string, unknown>>,
    data: Readonly<Record<string, unknown>>,
    setup?: TableSetupWizardSeed,
  ): Promise<readonly LockedTableOption[]>;
}

/**
 * A System's client message catalog: bundled with the registry (`messages`), or loaded on demand
 * (`loadMessages`) when it is too large to ride every sheet and session first load.
 */
export type BuiltinSystemRegistration = BuiltinSystemRegistrationBase &
  (
    | { messages(locale: string): SystemMessages; loadMessages?: never }
    | { loadMessages(locale: string): Promise<SystemMessages>; messages?: never }
  );

/** One plugin can own several slugs, each with independent data and presentation. */
export interface SystemPlugin {
  readonly systems: Readonly<Record<string, BuiltinSystemRegistration>>;
}
