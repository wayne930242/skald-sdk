/** The kinds that are read as a thing of the story: the page is drawn on a paper of that kind (ui/renderers/dress.ts). */
export const PAPER_KINDS = ["clipping", "journal", "letter", "note", "typed", "book"] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];

export const isPaper = (kind: string): kind is PaperKind => (PAPER_KINDS as readonly string[]).includes(kind);
