import { MINUTES_PER_DAY, modulo, setMinutes } from "./calendar";
import type { CalendarMoon } from "./definition";

const quarters = ["new", "first-quarter", "full", "last-quarter"] as const;
export type MoonPhase = (typeof quarters)[number];

function ageAt(moon: CalendarMoon, minutes: number) {
  const cycle = moon.cycleDays * MINUTES_PER_DAY;
  // Reduce first, so two valid but distant timestamps never overflow a difference.
  return modulo(modulo(setMinutes(minutes), cycle) - modulo(moon.newMoonMinutes, cycle), cycle);
}
/** The most recently reached quarter and the one-based day of this lunation. */
export function moonAt(
  moon: CalendarMoon,
  minutes: number,
): { phase: MoonPhase; lunarDay: number } {
  const age = ageAt(moon, minutes);
  return {
    phase: quarters[Math.floor((4 * age) / (moon.cycleDays * MINUTES_PER_DAY))],
    lunarDay: Math.floor(age / MINUTES_PER_DAY) + 1,
  };
}
/** Whole day containing the first phase crossing at or after the start of a span. */
export function firstPhaseDay(moon: CalendarMoon, phase: MoonPhase, startDay: number): number {
  const cycle = moon.cycleDays * MINUTES_PER_DAY;
  // A year boundary may lie outside the safe minute range even when the query is valid.
  const start = modulo(startDay, cycle) * MINUTES_PER_DAY;
  const age = modulo(start - modulo(moon.newMoonMinutes, cycle), cycle);
  const until = modulo((quarters.indexOf(phase) * cycle) / 4 - age, cycle);
  return startDay + Math.floor(until / MINUTES_PER_DAY);
}
