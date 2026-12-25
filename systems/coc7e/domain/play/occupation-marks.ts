import type { SkillItemData } from "../types";

/** Credit Rating is always an occupation skill: no mark adds or removes it. */
export const ALWAYS_OCCUPATIONAL = "credit_rating";

/** The two places a card keeps its occupation marks, written together. */
export interface OccupationMarks<T extends SkillItemData = SkillItemData> {
  skills: T[];
  occupationalSkills: string[];
}

function storedIds(occupationalSkills: unknown): string[] {
  return Array.isArray(occupationalSkills)
    ? occupationalSkills.filter((entry): entry is string => typeof entry === "string")
    : [];
}

/** Whether a row counts as an occupation skill: its own flag first, else the card's list (as the play model reads it). */
export function isOccupationMarked(row: Pick<SkillItemData, "id" | "occupational">, occupationalSkills: unknown): boolean {
  return row.id === ALWAYS_OCCUPATIONAL || (row.occupational ?? storedIds(occupationalSkills).includes(row.id));
}

/**
 * Marks or unmarks rows as occupation skills. A row's own `occupational` flag wins over the card's
 * `occupationalSkills` list, so both are written: the flag for the play view, the list for the
 * occupation skills dialog that reads it. Points, values and every other field stay as they are.
 */
export function setOccupationMarks<T extends SkillItemData>(
  rows: readonly T[],
  occupationalSkills: unknown,
  ids: readonly string[],
  marked: boolean,
): OccupationMarks<T> {
  const targets = new Set(ids.filter((id) => id !== ALWAYS_OCCUPATIONAL && rows.some((row) => row.id === id)));
  const skills = rows.map((row) => (targets.has(row.id) ? { ...row, occupational: marked } : row));
  const kept = storedIds(occupationalSkills).filter((id) => !targets.has(id));
  return { skills, occupationalSkills: marked ? [...kept, ...targets] : kept };
}
