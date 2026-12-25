import type { CLUE_ICONS, Question } from "./model";
export type SourceRef =
  | { origin: "scenario"; owner: string; version: string; key: string }
  | { origin: "extension"; owner: string; key: string };
export interface SourceClue {
  key: string;
  group: string;
  title: string;
  detail?: string;
  icon?: (typeof CLUE_ICONS)[number];
  image?: string;
}
export interface MysterySourceCase {
  ref: SourceRef;
  title: string;
  complexity: number | null;
  questions: (Pick<Question, "title" | "complexity"> & { key: string })[];
  clues: SourceClue[];
}
/** A ready-made mystery the GM may add, as the source list names it. */
export interface MysterySourceSummary {
  ref: SourceRef;
  title: string;
  complexity: number | null;
}
/** Which sources to list: the table, its System, and the locale the GM reads. */
export interface MysterySourceQuery {
  tableId: string;
  systemSlug: string | null;
  locale: string;
}
/**
 * Ready-made mysteries (ADR 0026 §案件來源): the ones this GM reads now, and one of them in a
 * locale as the table copies it. `load` of a source no `list` has named answers not found.
 */
export interface MysterySourcesPort {
  list(query: MysterySourceQuery): Promise<MysterySourceSummary[]>;
  load(ref: SourceRef, locale: string): Promise<MysterySourceCase>;
}
