import type { AnchorHTMLAttributes, ComponentType, ReactNode, RefObject } from "react";
import type { DiceRoll } from "@skald/dice";
import type { ExcelFormulaEvaluator } from "@skald/dice/formula";
import type { GameIconSource } from "@skald/sheet-sdk/lib/game-icons/client";
import { defineHostPort } from "./host-ports";
import type { RuleNode } from "../domain/system-pack/rule-nodes";
import type { SystemExtensionsPort } from "../domain/system-extensions";
import type { TableClocksPort } from "../domain/table-clocks-port";
import type { TableCreaturesPort } from "../domain/table-creatures-port";
import type { PlaceNotesPort } from "../domain/place-notes";
import type { TableMapSourcesPort } from "../domain/table-map-sources";
import type { TableMapsPort } from "../domain/table-maps-port";
import type { TableMysteriesPort } from "../domain/table-mysteries-port";
import type { PdfRenderer } from "./system-print";

export interface RulesTitle { key: string; title: string }
export interface RulesDocument extends RulesTitle { blocks: RuleNode[]; summary?: string | null }
export interface RulesHit extends RulesTitle { collection: string | null; snippet: string }
export interface SystemRulesReader {
  toc(): Promise<(RulesTitle & { parent_key: string | null })[]>;
  section(key: string): Promise<RulesDocument>;
  collections(): Promise<RulesTitle[]>;
  entries(collection: string, page: number): Promise<{ items: RulesTitle[]; hasMore: boolean }>;
  entry(collection: string, key: string): Promise<RulesDocument>;
  search(query: string): Promise<RulesHit[]>;
}
export const systemRulesPort = defineHostPort<(slug: string) => Promise<SystemRulesReader>>("systemRules");

/** Who is rolling at which table: the session a roll is posted to. */
export interface BoundRollSession {
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarUrl: string | null;
  currentTableId: string;
}

/** Posts `roll` to the session's chat; resolves false when it was not posted. */
export type RollSessionTransport = (roll: DiceRoll, session: BoundRollSession) => Promise<boolean>;

/** An editor previews locally; only an explicitly confirmed raster file goes back to the sheet. */
export interface PortraitEditorProps {
  src: string | null;
  name: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}

/** Uploading a character's portrait image as the signed-in user. */
export interface PortraitUploadPort {
  /** Optional editor, mounted only on request. Without it the first tap opens the device picker. */
  Editor?: ComponentType<PortraitEditorProps>;
  /** Calls `listener` when who is signed in changes; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
  /** Whether someone is signed in now: the upload is stored under their account. */
  isSignedIn(): boolean;
  /** Stores `file` as `characterId`'s portrait and resolves with its public URL. */
  upload(characterId: string, file: File): Promise<string>;
}

export interface CreatedCharacterPage {
  id: string;
  place: "gm" | "team";
  entityId: string | null;
}

export interface CreateCharacterRequest {
  from: "notes" | "relations" | "party";
  returnFocusRef?: RefObject<HTMLElement | null>;
  onCreated?(page: CreatedCharacterPage): void;
}

/** Optional, session-scoped. Hosts without a writable notebook omit this port. */
export const createCharacter = defineHostPort<(request: CreateCharacterRequest) => void>("createCharacter");

/** Only links observed in this session can identify a sheet handed to a player. */
export const npcNotes = defineHostPort<{
  open(pageId: string): void;
  remember?(pageId: string, sheetId: string): void;
  linkedSheet?(pageId: string): string | undefined;
}>("npcNotes");

export interface NpcGraphProps { tableId: string; pageId: string; portrait: string | null; gmPage: boolean }
export const npcGraph = defineHostPort<ComponentType<NpcGraphProps>>("npcGraph");

/** What a character's page shows of their ties, for the page to put its own frame and words around. */
export type CharacterTiesView =
  | { readonly status: "loading" }
  | { readonly status: "failed"; retry(): void }
  | {
      readonly status: "ready";
      /** The ties, in the System's words; null when the viewer sees none, whatever the reason. */
      readonly list: ReactNode | null;
      /** Reads again, when what is shown is the last that could be read. */
      readonly refresh: (() => void) | null;
      /** For a GM runner: the players see this character on the graph, by name and picture. */
      readonly shownToPlayers: boolean;
      /** Shows the character in 關係. */
      open(): void;
    };

export interface CharacterTiesProps {
  readonly tableId: string;
  /** Whose: a player's character, or whoever this note page is. */
  readonly of: { readonly characterId: string } | { readonly pageId: string };
  readonly phone: boolean;
  children(view: CharacterTiesView): ReactNode;
}

/**
 * A character's ties, read only. Lent when the table's System ties characters; it draws nothing at all,
 * the frame included, for a viewer without the 關係 tab.
 */
export const characterTies = defineHostPort<ComponentType<CharacterTiesProps>>("characterTies");

/** A link to a page of the host app; `href` is the path without the locale prefix. */
export type NavigationLink = ComponentType<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>;

/** A citation is plain text unless the host can link this viewer to the named volume. */
export interface RulebookLinkProps {
  slug: string;
  chapter: string;
  anchor: string;
  children: ReactNode;
}

/** Starts the Excel engine for `{{excel:…}}` formulas (loaded on demand). */
export type ExcelFormulaEvaluatorFactory = () => Promise<ExcelFormulaEvaluator>;

/**
 * The ports sheet code reads from its host. The app registers every one of them
 * (`app/[locale]/host-ports.tsx`, checked by a test); another host registers those it can
 * serve, and the rest show as unavailable.
 */
export const corePorts = {
  systemRules: systemRulesPort,
  /** Posts a roll to the bound table session's chat. */
  sheetActorId: defineHostPort<() => string | undefined>("sheetActorId"),
  rollSessionSender: defineHostPort<RollSessionTransport>("rollSessionSender"),
  portraitUpload: defineHostPort<PortraitUploadPort>("portraitUpload"),
  navigationLink: defineHostPort<NavigationLink>("navigationLink"),
  rulebookLink: defineHostPort<ComponentType<RulebookLinkProps>>("rulebookLink"),
  /** game-icons.net SVGs, fetched on demand (the 6.7 MB set never ships to the browser). */
  gameIconSource: defineHostPort<GameIconSource>("gameIconSource"),
  /** Renders the serialized print pages to a PDF (下載 PDF). */
  pdfRenderer: defineHostPort<PdfRenderer>("pdfRenderer"),
  excelFormulaEvaluator: defineHostPort<ExcelFormulaEvaluatorFactory>("excelFormulaEvaluator"),
  /** A System's extensions the signed-in caller reads; read it with `useSystemExtensions`. */
  systemExtensions: defineHostPort<SystemExtensionsPort>("systemExtensions"),
  /** A table's progress clocks for a sheet at that table (a long-term project). */
  tableClocks: defineHostPort<TableClocksPort>("tableClocks"),
  /** Device-local notes for a place; never shared. */
  placeNotes: defineHostPort<PlaceNotesPort>("placeNotes"),
  /** The map sources a table's caller reads (ADR 0023): the System's own, then its extensions'. */
  tableMapSources: defineHostPort<TableMapSourcesPort>("tableMapSources"),
  /** A table's maps for a sheet at that table (ADR 0023): turf, claim cells, "show on the map". */
  tableMaps: defineHostPort<TableMapsPort>("tableMaps"),
  /**
   * A table's pending theories for a sheet at that table (ADR 0026): a sheet's 建立理論 control rolls
   * one and records the result. The session binds the live one; elsewhere none is pending.
   */
  tableMysteries: defineHostPort<TableMysteriesPort>("tableMysteries"),
  /** A System's creature cards: 建立 NPC's blank card and catalogs, and a catalog creature's stats. */
  tableCreatures: defineHostPort<TableCreaturesPort>("tableCreatures"),
} as const;

export type CorePortId = keyof typeof corePorts;
