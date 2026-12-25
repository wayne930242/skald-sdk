import type { PartyResourceReader } from "../domain/party-resource-reader";
import type { ComponentType, ReactNode } from "react";
import type { LoadedSystem } from "@skald/types/system";
import type { AbstractIntlMessages } from "next-intl";
import type { HostPortBinding } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import type { TablePartyStatus, TablePartySummary, TableRulesCharacterScope, TableRulesScope, TableRulesTransport } from "../domain/contracts";

export interface TableRulesPluginUi {
  /**
   * 形象, the first page of 角色卡 at a table: everything in play at a glance, the scene's and each
   * character's (Fate's aspects; tags and statuses elsewhere). The page draws its own GM tools and
   * gates them on `scope.viewer`. `ui/overview` has the parts that hold no System's rules.
   */
  readonly overview?: ComponentType<TableOverviewProps>;
  /**
   * The System's rules book, at the top of the session's 規則書 tab with the table's licensed books
   * (ADR 0028). Members only: a spectator never gets it.
   */
  readonly rulesBook?: ComponentType<{ scope: TableRulesScope }>;
  /** The content of the plugin's own session tab, declared by `TableRulesRegistration.tableTab`. */
  readonly tableTab?: ComponentType<{ scope: TableRulesScope }>;
  /** Keep notices in this slot after changing tabs; deliver only to their authorized target. */
  readonly tableNotice?: ComponentType<{ scope: TableRulesScope }>;
  readonly sheetActions?: {
    readonly Actions?: ComponentType<{ scope: TableRulesCharacterScope }>;
    readonly SceneConfirm?: ComponentType<{ scope: TableRulesCharacterScope }>;
  };
  /**
   * GM runners only: the scenario reader's action for a scene's board preset (ADR 0017 §6c),
   * applied into the table's open scene. `preset` is the scenario's stored, untrusted envelope.
   */
  readonly scenarioSceneBoardAction?: ComponentType<{ scope: TableRulesScope; versionId: string; preset: unknown }>;
}

/** One card of the party strip, as this viewer has it: the same set, order and hidden rules. */
export interface TableOverviewCharacter {
  readonly id: string;
  readonly name: string;
  /** Who plays it. */
  readonly player: string;
  /** The sheet's System: a card of another System has no content this plugin reads. */
  readonly systemSlug: string;
  /** Drawn by the session, square, filling its box. */
  readonly portrait: ReactNode;
  readonly data: Readonly<Record<string, unknown>>;
  /** The database's own rule (`can_edit_character`), as on the sheet. */
  readonly canEdit: boolean;
  /** The sheet shows this viewer its secrets: their own card, or the table owner's view. */
  readonly seesSecrets: boolean;
}

export interface TableOverviewProps {
  readonly scope: TableRulesScope;
  readonly characters: readonly TableOverviewCharacter[];
  /** The sheet 角色卡 holds behind this page: its last roll is the one an invoke answers. */
  readonly openCharacterId: string | null;
  readonly phone: boolean;
  /** Shows that character's sheet. */
  openSheet(characterId: string): void;
  /**
   * Changes a saved sheet in place: `change` runs on the newest saved record and again on a
   * conflict, so it changes only what it was asked to; null refuses. Only the fields it returned
   * differently are written, by the sheet's own write path, and an open copy merges them.
   * Resolves once the page's data is current; false when refused.
   */
  editSheet(characterId: string, change: (saved: Readonly<Record<string, unknown>>) => Record<string, unknown> | null): Promise<boolean>;
}

export type TableRulesUiSlot = keyof TableRulesPluginUi;

/** The icons a plugin's session tab may use; the session draws them. */
export const TABLE_RULES_TAB_ICONS = ["flag", "swords", "landmark", "scroll"] as const;
export type TableRulesTabIcon = (typeof TABLE_RULES_TAB_ICONS)[number];

/**
 * A plugin's own tab in the session's tab list (ADR 0015 amendment, ADR 0024 §「派系」分頁), known
 * before `load()`: the session lists it after its own tabs and mounts the `tableTab` slot only
 * when it opens. Not for spectators (no slot is). `id` is its `?tab=` name: lowercase words with
 * hyphens, never one of the session's own tab names. `labelKey` is read from `loadMessages`.
 */
export interface TableRulesTabDeclaration {
  readonly id: string;
  readonly icon: TableRulesTabIcon;
  readonly labelKey: string;
  /**
   * How much of a desktop session the tab takes: `wide` fills the session area with the chat folded
   * to a rail (a board or a map); `narrow` (the default) sits beside the chat.
   */
  readonly width?: "narrow" | "wide";
}

/** What the session hands a plugin's sheet ports: the viewer's scope and the kit's transport. */
export interface TableRulesSheetPortsContext {
  readonly scope: TableRulesScope;
  readonly transport: TableRulesTransport;
}

/**
 * Host ports the plugin lends to everything the session shows at its table (organization sheets,
 * their print, the map's holder picker), built over the kit's transport. Called once per table and
 * signed-in user: a scope change within them (a character joining or shared) keeps the bindings,
 * so they may depend on the table and user only. Until they load, the session lends
 * `tableRulesSheetPortsStatus` (loading, or failed with a retry). Spectators get them too,
 * read-only by the server's rules.
 */
export type TableRulesSheetPorts = (context: TableRulesSheetPortsContext) => readonly HostPortBinding[];
export interface PartyRollsProps {
  system: LoadedSystem;
  data: Record<string, unknown>;
  phone: boolean;
  children: (actions: { resources: ReadonlyMap<string, ReactNode>; skills: ReactNode; subtitle?: string }) => ReactNode;
}

export interface TableRulesRegistration {
  readonly pluginId: string;
  readonly protocolVersion: number;
  readonly systemSlugs: readonly string[];
  /** The host mounts only these slots. An empty list never loads UI. */
  readonly slots: readonly TableRulesUiSlot[];
  /** The plugin's session tab; requires the `tableTab` slot. */
  readonly tableTab?: TableRulesTabDeclaration;
  /**
   * Spectators get the overview too, read-only: from the server's per-viewer projection (Fate's
   * 形象, SPEC item 6), or from the sheets the party strip already opens to them. Without it a
   * spectator has no such page.
   */
  readonly overviewForSpectators?: boolean;
  /**
   * The overview holds the GM's tools (Fate's points and scene), so 桌設定's 「規則選項」 row opens it.
   * Without it the page has nothing to set up and the row stays away.
   */
  readonly overviewGmTools?: boolean;
  load(): Promise<TableRulesPluginUi>;
  /** Pure entry, independent of `load()`: see `TableRulesSheetPorts`. */
  loadSheetPorts?(): Promise<TableRulesSheetPorts>;
  /** A shared organization sheet's table-character reference list, to label the party's existing cards. */
  readonly organizationPartyMemberField?: string;
  /** Public list lengths and identity only, never the GM notes. */
  readonly organizationCard?: {
    counts: readonly { field: string; labelKey: string }[];
    details: readonly { field: string; labelPrefix?: string; labelSuffix?: string }[];
  };
  /** Mounted only for an editable, readable sheet with this registration. */
  readonly PartyRolls?: ComponentType<PartyRollsProps>;
  /** Pure selector entry: keep this import independent of the UI entry. */
  loadPartySummary?(): Promise<TablePartySummary>;
  loadPartyResources?(): Promise<PartyResourceReader>;
  /** All applicable controls, including inactive flags; independent of UI and summary projection. */
  loadPartyStatus?(): Promise<TablePartyStatus>;
  /** The table rules catalog, shared by the UI slots and party summary labels. */
  loadMessages?(locale: string): Promise<AbstractIntlMessages>;
}

export type ResolveTableRules = (systemSlug: string | null) => TableRulesRegistration | undefined;

export interface MountedTableRules {
  readonly registration: TableRulesRegistration;
  readonly scope: TableRulesScope;
}
