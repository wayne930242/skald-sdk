/**
 * Ammunition on a weapon row (the current count stays on the row's `ammo`).
 *
 * Only a row whose `ammo` is a whole number is tracked: catalog texts such as `-`, `disposable` or
 * `20/30/50` (a choice of magazines) are not counts. The full load is the row's `ammoMax` once
 * recorded, else the catalog weapon's load, else the count the row has when it first spends one.
 */

export interface AmmoState {
  current: number;
  max: number;
}

type Row = Record<string, unknown>;

const COUNT = /^\d+$/;

export function readWholeCount(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  if (typeof value !== "string" || !COUNT.test(value.trim())) return undefined;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

/** The row's loaded rounds and full load; null when the row does not track ammunition. */
export function readAmmo(row: { ammo?: unknown; ammoMax?: unknown }, catalogAmmo?: string): AmmoState | null {
  const current = readWholeCount(row.ammo);
  if (current === undefined) return null;
  const max = readWholeCount(row.ammoMax) ?? readWholeCount(catalogAmmo) ?? current;
  // A count typed above the recorded load (edit mode) is the new load.
  return { current, max: Math.max(max, current) };
}

function rowId(row: unknown): unknown {
  return row !== null && typeof row === "object" ? (row as Row).id : undefined;
}

function withRounds(rows: readonly unknown[], id: string, next: (row: Row, ammo: AmmoState) => number | null, catalogAmmo?: string): unknown[] {
  let changed = false;
  const out = rows.map((row) => {
    if (rowId(row) !== id) return row;
    const ammo = readAmmo(row as Row, catalogAmmo);
    if (!ammo) return row;
    const current = next(row as Row, ammo);
    if (current === null || current === ammo.current) return row;
    changed = true;
    // The load is recorded with the first change, so a reload knows it after the count drops.
    return { ...(row as Row), ammo: String(current), ammoMax: String(ammo.max) };
  });
  return changed ? out : (rows as unknown[]);
}

/** One round fired from row `id`; the same array when the row is empty or does not track ammunition. */
export function spendRound(rows: readonly unknown[], id: string, catalogAmmo?: string): unknown[] {
  return withRounds(rows, id, (_row, ammo) => (ammo.current > 0 ? ammo.current - 1 : null), catalogAmmo);
}

/** Row `id` loaded to its full load. */
export function reload(rows: readonly unknown[], id: string, catalogAmmo?: string): unknown[] {
  return withRounds(rows, id, (_row, ammo) => ammo.max, catalogAmmo);
}

/** Row `id` set back to `current` rounds (a reload's undo). */
export function setRounds(rows: readonly unknown[], id: string, current: number, catalogAmmo?: string): unknown[] {
  return withRounds(rows, id, (_row, ammo) => Math.min(Math.max(0, Math.trunc(current)), ammo.max), catalogAmmo);
}
