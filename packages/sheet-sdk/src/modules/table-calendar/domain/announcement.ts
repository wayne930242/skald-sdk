/** One announced adjustment of a table's game time, as a chat row carries it (`dice_data.gameTime`). */
export interface GameTimeAnnouncement {
  readonly event: "adjusted";
  /** The calendar the table used then; a reader formats the time with it. */
  readonly presetId: string;
  /** The game time after the adjustment. */
  readonly minutes: number;
  /** How far it moved, in minutes: positive forward, negative back, never zero. */
  readonly delta: number;
  /** The DB snapshots public or semi-hidden names; a hidden journey has no such field. */
  readonly journey?: { readonly id: string; readonly title: string };
}

const safe = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);

/** The announcement a chat row reports, or null for anything else (a row the server never wrote). */
export function parseGameTimeAnnouncement(input: unknown): GameTimeAnnouncement | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const row = input as Record<string, unknown>;
  if (row.v !== 1 || row.event !== "adjusted") return null;
  if (typeof row.presetId !== "string" || !row.presetId) return null;
  if (!safe(row.minutes) || !safe(row.delta) || row.delta === 0) return null;
  const j = row.journey;
  const journey = j && typeof j === "object" && "id" in j && typeof j.id === "string" && "title" in j && typeof j.title === "string"
    ? { id: j.id, title: j.title } : null;
  return { event: "adjusted", presetId: row.presetId, minutes: row.minutes, delta: row.delta, ...(journey && { journey }) };
}
