import { z } from "zod";

export const LIMITS = {
  mysteries: 50,
  /** A caller adds at most 60 as they count (a GM runner every clue, a player the delivered ones, ADR 0036). */
  clues: 60,
  /** What a case may hold, so what a projection may carry. */
  storedClues: 120,
  /**
   * The pins a caller may add up to, counting only the pins they see. A board may hold more:
   * players pin handouts others cannot read, so a GM runner's projection, or a player's, can carry
   * more than 30; the view's pin arrays take no maximum.
   */
  pins: 30,
  title: 120,
  clueTitle: 200,
  /** A new handbook page's title from the 案件 tab (clue.mark title). A page clue projects up to clueTitle. */
  pageTitle: 100,
  /** A page clue's excerpt. */
  excerpt: 160,
  detail: 1000,
  note: 4000,
  statement: 300,
  complexity: 20,
} as const;
export const CLUE_ICONS = [
  "ticket",
  "letter",
  "key",
  "clock",
  "photo",
  "document",
  "object",
  "place",
] as const;
export const id = z.string().min(1);
/**
 * Text the server bounds with char_length, which counts characters (code points); zod's max counts
 * UTF-16 units, so an emoji would count twice and one page could break the tab.
 */
export const chars = (max: number, min = 0) =>
  z.string().refine((text) => {
    const length = Array.from(text).length;
    return length >= min && length <= max;
  }, { message: `between ${min} and ${max} characters` });
export const complexity = z.int().min(0).max(LIMITS.complexity);
export const state = z.enum(["open", "solved"]);
export const position = z.strictObject({
  x: z.int().min(0).max(18),
  y: z.int().min(0).max(92),
});
export const question = z.strictObject({
  id,
  title: id,
  complexity,
  status: state,
});
export const clueText = z.strictObject({
  title: chars(LIMITS.clueTitle, 1),
  group: z.string().regex(/^[a-z0-9-]{1,32}$/),
  detail: chars(LIMITS.detail).optional(),
  icon: z.enum(CLUE_ICONS).optional(),
  image: id.optional(),
});
/**
 * A clue that is a handbook page (ADR 0036): its title, excerpt and first image come from the page
 * (a team page, or for GM runners the GM page) or from its release (everyone else). Its words are
 * the page's, so it has no detail of its own.
 */
const pageFields = {
  pageId: id.optional(),
  space: z.enum(["team", "gm"]).optional(),
  excerpt: chars(LIMITS.excerpt).optional(),
  /** The page's first image, as its src. */
  imageSrc: id.optional(),
  /** Who marked the page: for players on team pages only. */
  markedBy: id.optional(),
};
export const visibleClue = clueText.extend({
  id,
  revealedAt: z.iso.datetime({ offset: true }),
  position: position.nullable(),
  ...pageFields,
});
export const clue = visibleClue.extend({
  revealedAt: visibleClue.shape.revealedAt.nullable(),
});
/** A GM page's release as GM runners see it: not issued, to all, to some players, revoked. */
export const pageRelease = z.enum(["none", "all", "selected", "revoked"]);
/**
 * A card pinned on the board (ADR 0026 Q5, ADR 0036 slice B): a handout release the viewer reads,
 * or a page of the team handbook, which every member reads. A team pin carries its page's excerpt
 * and first image; a handout's come from the session's list.
 */
export const pin = z.strictObject({
  pageId: id,
  source: z.enum(["handout", "team"]),
  title: id,
  excerpt: chars(LIMITS.excerpt).optional(),
  imageSrc: id.optional(),
  pinnedAt: visibleClue.shape.revealedAt,
  pinnedBy: id,
  position: position.nullable(),
});
export const citation = z.strictObject({
  clueId: id,
  role: z.enum(["included", "explained"]),
});
export const theory = z.strictObject({
  id,
  questionId: id.nullable(),
  number: z.int().positive(),
  statement: chars(LIMITS.statement, 1),
  citations: z.array(citation),
  proposedBy: id,
  status: z.enum(["pending", "solved", "unsolved", "withdrawn"]),
  complexity,
  clueCount: z.int().nonnegative(),
  rollTotal: z.int().nullable(),
  tier: id.nullable(),
  revision: z.int().nonnegative(),
});
export const mystery = z.strictObject({
  id,
  title: chars(LIMITS.title, 1),
  complexity: complexity.nullable(),
  status: state,
  sourceOrigin: z.enum(["scenario", "extension"]).nullable(),
  questions: z.array(question),
  clues: z.array(visibleClue).max(LIMITS.storedClues),
  pins: z.array(pin),
  theories: z.array(theory),
});
export const gmMystery = mystery.extend({
  visibility: z.enum(["gm", "table"]),
  gmNote: chars(LIMITS.note).nullable(),
  revision: z.int().nonnegative(),
  clues: z
    .array(clue.extend({
      revision: z.int().nonnegative(),
      release: pageRelease.optional(),
      /** A GM page issued to players: the card they get (release title, masked excerpt and image), for the preview. */
      playerTitle: chars(LIMITS.clueTitle, 1).optional(),
      playerExcerpt: chars(LIMITS.excerpt).optional(),
      playerImageSrc: id.optional(),
    }))
    .max(LIMITS.storedClues),
  /** GM runners keep a revoked handout pinned, flagged revoked. */
  pins: z.array(pin.extend({ revoked: z.boolean() })),
});
export type Question = z.infer<typeof question>;
export type Mystery = z.infer<typeof mystery>;
/** A mystery as GM runners see it: every clue, the GM note, revisions and revoked pins. */
export type GmMystery = z.infer<typeof gmMystery>;
export type Clue = z.infer<typeof clue>;
export type GmClue = GmMystery["clues"][number];
export type PageRelease = z.infer<typeof pageRelease>;
export type Pin = z.infer<typeof pin>;
export type Theory = z.infer<typeof theory>;
export type Position = z.infer<typeof position>;
