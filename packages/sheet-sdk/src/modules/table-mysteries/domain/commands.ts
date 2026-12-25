import type { Clue, Position, Theory, Mystery } from "./model";
import type { MysterySourceCase } from "./source";
type Text = Pick<Clue, "title" | "group" | "detail" | "icon" | "image">;
type Version = { expectedRevision: number };
type Case = { mysteryId: string };
type Target = { theoryId: string } & Version;
/**
 * The masked page a GM page clue is delivered as (ADR 0036): the handbook's own release of the
 * page, issued to the whole table in the same transaction. Omitted when the page is already
 * issued to all.
 */
export interface ClueRelease {
  readonly html: string;
  readonly summary: string;
  readonly revealMode: "whole" | "staged";
  readonly revealedBlockIds: readonly string[];
  readonly hiddenCount: number;
}
type Mark = Case & { group?: string; icon?: Clue["icon"] } & ({ pageId: string } | { title: string });
type Fields = {
  "mystery.create": { title: string; complexity: number | null; clues: Text[] };
  "mystery.add_from_source": { source: MysterySourceCase };
  "mystery.update": Case &
    Version & {
      patch: Partial<
        Pick<Mystery, "title" | "complexity" | "status"> & {
          gmNote: string | null;
          visibility: "gm" | "table";
          sortOrder: number;
        }
      >;
    };
  "mystery.remove": Case & Version;
  "clue.add": Case & { clue: Text };
  /** A handbook page as a clue: a team page (delivered at once) or a GM page; title: a new GM page. */
  "clue.mark": Mark;
  /** A page clue takes only group and icon; its words are its page's. */
  "clue.update": { clueId: string; patch: Partial<Text> } & Version;
  "clue.reveal": { clueId: string; release?: ClueRelease } & Version;
  /** A player's projection has no revision: they leave it out (ADR 0036). */
  "clue.remove": { clueId: string; expectedRevision?: number };
  "board.move": Case & {
    kind: "clue" | "pin";
    cardId: string;
    position: Position;
  };
  "pin.add": Case & { pageId: string };
  "pin.remove": Case & { pageId: string };
  "theory.propose": Case &
    Pick<Theory, "statement" | "questionId" | "citations"> & {
      characterId: string | null;
    };
  "theory.record": Target & {
    total: number;
    tier: string;
    solved: boolean;
    rollRef: string | null;
  };
  "theory.adjust": Target & { tier: string; solved: boolean };
} & Record<"theory.withdraw" | "theory.remove", Target> &
  Record<
    "clue.unreveal",
    { clueId: string } & Version
  >;
export type MysteryCommand = {
  [K in keyof Fields]: { type: K } & Fields[K];
}[keyof Fields];
export function command<K extends keyof Fields>(
  type: K,
  fields: Fields[K],
): { type: K } & Fields[K] {
  return { ...fields, type };
}
