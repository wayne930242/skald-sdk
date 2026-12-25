import type { ComponentType } from "react";
import { defineHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";

/**
 * What the CoC sheet reads from its host. Each is optional: a host that lends none has no fellows
 * picker, no apply prompt for a table's setup, and shows a card in the page's own language.
 */

export interface FellowTable {
  id: string;
  name: string;
}

/** A character at one of the card's tables that the player may add as a fellow investigator. */
export interface FellowCandidate {
  characterId: string;
  name: string;
  /** The `player` text of that card, when it has one. */
  player: string;
  tableId: string;
}

/** Where the card plays and who else is there; no tables is a standalone card (custom entry only). */
export interface FellowSource {
  tables: readonly FellowTable[];
  candidates: readonly FellowCandidate[];
}

/** The tables a card plays at and the characters there, by the card's cloud id. */
export const cocFellowsPort = defineHostPort<{ load(characterId: string): Promise<FellowSource> }>("coc7e.fellows");

/** The prompt that offers a table copy its table's changed setup; it reads the play view's context. */
export const cocTableSetupPromptPort = defineHostPort<ComponentType>("coc7e.tableSetupPrompt");

/** The language of the translation the viewer picked for a System's cards; none picked is undefined. */
export interface CocCardLocale {
  get(slug: string): string | undefined;
  /** Calls `listener` when a pick changes; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}
export const cocCardLocalePort = defineHostPort<CocCardLocale>("coc7e.cardLocale");
