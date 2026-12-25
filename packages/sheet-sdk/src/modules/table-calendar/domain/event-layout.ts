import { MINUTES_PER_DAY, modulo } from "./calendar";

/** The days an event covers, as day indices (minutes / 1440, floored), first and last inclusive. */
export interface EventDays {
  readonly first: number;
  readonly last: number;
}

/**
 * An event's days. Its end is exclusive: an event ending at midnight does not
 * reach the next day, and a moment (end = start) covers the day it happens on.
 */
export function eventDays(start: number, end: number): EventDays {
  const first = Math.floor(start / MINUTES_PER_DAY);
  return { first, last: end > start ? Math.floor((end - 1) / MINUTES_PER_DAY) : first };
}

/** Where a drag lands: the same time of day and duration, moved by whole days. */
export function shiftedStart(start: number, days: number): number {
  return start + days * MINUTES_PER_DAY;
}

/** The start of a new event on a day, keeping the clock of `now` (the GM's current hour). */
export function startOnDay(day: number, now: number): number {
  return day * MINUTES_PER_DAY + modulo(now, MINUTES_PER_DAY);
}

export interface RowSegment<T> {
  readonly item: T;
  /** The first column, zero-based, and how many columns the segment spans. */
  readonly column: number;
  readonly span: number;
  /** Zero-based lane under the day numbers. */
  readonly lane: number;
  /** The event goes on before this row's first column or after its last. */
  readonly continuesBefore: boolean;
  readonly continuesAfter: boolean;
}

/**
 * Lay out one row of the month grid: each event that touches the row's days becomes one segment,
 * placed in the first lane free across all of its columns. Longer events go first, so a bar keeps
 * its lane and single days fill in around it (like Google Calendar's month view).
 * `days` is the row's day indices, null for a blank cell; a row's days are consecutive.
 */
export function layoutRow<T extends EventDays>(days: readonly (number | null)[], items: readonly T[]) {
  const columns = days.flatMap((day, column) => (day === null ? [] : [{ day, column }]));
  if (columns.length === 0) return { segments: [] as RowSegment<T>[], lanes: 0 };
  const rowFirst = columns[0].day;
  const rowLast = columns[columns.length - 1].day;
  const columnOf = (day: number) => columns[0].column + (day - rowFirst);
  const touching = items
    .filter((item) => item.last >= rowFirst && item.first <= rowLast)
    .map((item, order) => ({ item, order, from: Math.max(item.first, rowFirst), to: Math.min(item.last, rowLast) }))
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from) || a.order - b.order);
  const taken: boolean[][] = [];
  const segments = touching.map(({ item, from, to }) => {
    const column = columnOf(from);
    const span = to - from + 1;
    let lane = 0;
    while (taken[lane]?.slice(column, column + span).some(Boolean)) lane++;
    taken[lane] ??= [];
    for (let c = column; c < column + span; c++) taken[lane][c] = true;
    return { item, column, span, lane, continuesBefore: item.first < rowFirst, continuesAfter: item.last > rowLast };
  });
  return { segments, lanes: taken.length };
}

/** The events on one day, in the order the grid lists them. */
export function itemsOnDay<T extends EventDays>(day: number, items: readonly T[]): T[] {
  return items.filter((item) => item.first <= day && item.last >= day);
}

/** Split the grid's cells into rows of `length`. */
export function gridRows<T>(cells: readonly T[], length: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < cells.length; i += length) rows.push(cells.slice(i, i + length));
  return rows;
}
