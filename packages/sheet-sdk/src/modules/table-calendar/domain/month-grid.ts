import {
  daysBefore,
  MINUTES_PER_DAY,
  minutesToDate,
  modulo,
  segmentLength,
  weekdayAt,
} from "./calendar";
import type { CalendarName, CalendarSegment } from "./definition";
import { holidaysOn } from "./holidays";
import type { CalendarPreset } from "./preset";
import { firstPhaseDay } from "./sky";

const phases = ["new", "first-quarter", "full", "last-quarter"] as const;
const relativePage = 28;
const firstDay = Math.floor(Number.MIN_SAFE_INTEGER / MINUTES_PER_DAY);
const lastDay = Math.floor(Number.MAX_SAFE_INTEGER / MINUTES_PER_DAY);
const startMinute = (index: number) => Math.max(Number.MIN_SAFE_INTEGER, index * MINUTES_PER_DAY);
const reachable = (index: number) => index >= firstDay && index <= lastDay;

export interface GridDay {
  index: number;
  day: number;
  festival?: { name: CalendarName; length: number };
  holidays: readonly CalendarName[];
  phases: { moon: CalendarName; phase: (typeof phases)[number] }[];
}

/** Browse by day index, not local Date: festivals need not advance the weekday, and a year may skip zero. */
export function monthGrid(preset: CalendarPreset, anchor: number) {
  const cal = preset.definition;
  const date = minutesToDate(cal, anchor);
  const index = Math.floor(anchor / MINUTES_PER_DAY);
  let start = index - modulo(index, relativePage),
    length = relativePage,
    offset = 0;
  let month: CalendarSegment | null = null,
    year: number | null = null;
  let weekdays: readonly CalendarName[] = [];
  let previous = start - 1,
    next = start + length;
  const festivals: GridDay[] = [];
  function cell(i: number, day: number, festival?: GridDay["festival"]): GridDay {
    return {
      index: i,
      day,
      festival,
      holidays: holidaysOn(preset, startMinute(i)),
      phases: cal.moons.flatMap((moon) =>
        phases.filter((p) => firstPhaseDay(moon, p, i) === i).map((phase) => ({ moon, phase })),
      ),
    };
  }
  if (cal.kind === "civil" && date.kind === "civil") {
    year = date.year;
    // Each month owns its following festivals. Festivals before the first month belong to the year's first page.
    const segments = cal.segments;
    const active = segments.findIndex((s) => s.id === date.segment);
    const first = segments.findIndex((s) => s.kind === "month");
    let pos = Math.max(active, first);
    while (segments[pos].kind !== "month") pos--;
    month = segments[pos];
    start = daysBefore(cal, year, month.id).day;
    length = segmentLength(cal, year, month);
    previous = (pos === first ? daysBefore(cal, year, segments[0].id).day : start) - 1;
    let end = pos + 1;
    while (end < segments.length && segments[end].kind === "festival") end++;
    next = start + length;
    for (const festival of [
      ...(pos === first ? segments.slice(0, pos) : []),
      ...segments.slice(pos + 1, end),
    ]) {
      const begin = daysBefore(cal, year, festival.id).day;
      const count = segmentLength(cal, year, festival);
      for (let n = 0; n < count; n++)
        if (reachable(begin + n))
          festivals.push(cell(begin + n, n + 1, { name: festival, length: count }));
      next = Math.max(next, begin + count);
    }
    weekdays =
      preset.id === "gregorian"
        ? [...cal.weekdays.slice(-1), ...cal.weekdays.slice(0, -1)]
        : cal.weekdays;
    const valid = Math.max(start, firstDay);
    const dayName = weekdayAt(cal, startMinute(valid));
    offset = modulo(
      weekdays.findIndex((w) => w.id === dayName?.id) - (valid - start),
      weekdays.length,
    );
  }
  const columns = weekdays.length || 7;
  const cells = Array.from({ length: Math.ceil((offset + length) / columns) * columns }, (_, n) => {
    const d = n - offset,
      i = start + d;
    return d < 0 || d >= length || !reachable(i) ? null : cell(i, month ? d + 1 : i + 1);
  });
  return {
    month,
    year,
    weekdays,
    columns,
    cells,
    festivals,
    start,
    length,
    previous: reachable(previous) ? startMinute(previous) : null,
    next: reachable(next) ? startMinute(next) : null,
  };
}

/** Selecting another date changes the day, never the current clock. */
export function keepTime(index: number, now: number) {
  const value = index * MINUTES_PER_DAY + modulo(now, MINUTES_PER_DAY);
  return Number.isSafeInteger(value) ? value : null;
}
