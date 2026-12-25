import type {
  CalendarDefinition,
  CalendarName,
  CalendarSegment,
  CivilCalendar,
} from "./definition";

export const MINUTES_PER_DAY = 1440;
interface TimeOfDay {
  hour: number;
  minute: number;
}
export type CalendarDate = TimeOfDay &
  (
    | { kind: "civil"; year: number; segment: string; day: number }
    | { kind: "relative"; day: number }
  );
export type GameTimeCommand =
  | { kind: "advance"; minutes: number }
  | { kind: "set"; minutes: number };

/** Minutes cross JSON boundaries as numbers. Never silently round a database integer. */
export function setMinutes(value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError("Expected a safe integer");
  return value;
}
export function addMinutes(now: number, delta: number): number {
  return setMinutes(setMinutes(now) + setMinutes(delta));
}
export function diffMinutes(from: number, to: number): number {
  return setMinutes(setMinutes(to) - setMinutes(from));
}
export function modulo(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

function checkYear(cal: CivilCalendar, year: number) {
  if (!Number.isSafeInteger(year) || (!cal.yearZero && year === 0))
    throw new RangeError("Invalid calendar year");
}
/** Consecutive indices even for calendars which label adjacent years -1 and 1. */
function ordinal(cal: CivilCalendar, year: number) {
  return !cal.yearZero && year < 0 ? year + 1 : year;
}
function label(cal: CivilCalendar, index: number) {
  return !cal.yearZero && index <= 0 ? index - 1 : index;
}
export function isLeapYear(cal: CivilCalendar, year: number): boolean {
  checkYear(cal, year);
  const rule = cal.leap;
  if (!rule) return false;
  if (rule.kind === "every") return year % rule.every === 0;
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}
export function segmentLength(cal: CivilCalendar, year: number, segment: CalendarSegment): number {
  return (
    segment.days + (cal.leap?.target === segment.id && isLeapYear(cal, year) ? cal.leap.addDays : 0)
  );
}
/** Signed count before the start of this year, relative to year 1. */
function precedingLeaps(cal: CivilCalendar, year: number) {
  const rule = cal.leap;
  if (!rule) return 0;
  const n = year - 1;
  const count =
    rule.kind === "every"
      ? Math.floor(n / rule.every)
      : Math.floor(n / 4) - Math.floor(n / 100) + Math.floor(n / 400);
  return count + (!cal.yearZero && year < 0 ? 1 : 0);
}
function ordinaryDays(cal: CivilCalendar, weekOnly: boolean) {
  return cal.segments.reduce((total, s) => total + (!weekOnly || s.inWeek ? s.days : 0), 0);
}
function startOfYear(cal: CivilCalendar, year: number, base: number, leapDays: number) {
  return (
    (ordinal(cal, year) - ordinal(cal, cal.epochYear)) * base +
    (precedingLeaps(cal, year) - precedingLeaps(cal, cal.epochYear)) * leapDays
  );
}
export function daysBefore(cal: CivilCalendar, year: number, segment: string, weekOnly = false) {
  const leapDays =
    !weekOnly || cal.segments.some((s) => s.id === cal.leap?.target && s.inWeek)
      ? (cal.leap?.addDays ?? 0)
      : 0;
  let day = startOfYear(cal, year, ordinaryDays(cal, weekOnly), leapDays);
  for (const s of cal.segments) {
    if (s.id === segment) return { day, segment: s };
    if (!weekOnly || s.inWeek) day += segmentLength(cal, year, s);
  }
  throw new RangeError("Unknown calendar segment");
}
export function dateToMinutes(cal: CalendarDefinition, date: CalendarDate): number {
  const { day, hour, minute } = date;
  if (
    !Number.isSafeInteger(day) ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour >= 24 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute >= 60
  )
    throw new RangeError("Invalid day or time");
  let index: number;
  if (cal.kind === "relative" && date.kind === "relative") index = day - 1;
  else if (cal.kind === "civil" && date.kind === "civil") {
    checkYear(cal, date.year);
    const start = daysBefore(cal, date.year, date.segment);
    if (day < 1 || day > segmentLength(cal, date.year, start.segment))
      throw new RangeError("Day outside segment");
    index = start.day + day - 1;
  } else throw new RangeError("Date belongs to another calendar kind");
  return setMinutes(index * MINUTES_PER_DAY + (hour * 60 + minute));
}
export function minutesToDate(cal: CalendarDefinition, minutes: number): CalendarDate {
  const time = modulo(setMinutes(minutes), MINUTES_PER_DAY);
  const clock = { hour: Math.floor(time / 60), minute: time % 60 };
  const day = Math.floor(minutes / MINUTES_PER_DAY);
  if (cal.kind === "relative") return { kind: "relative", day: day + 1, ...clock };
  // Every year contains at least base days. Binary search indices, not display years.
  const base = ordinaryDays(cal, false),
    extra = cal.leap?.addDays ?? 0,
    epoch = ordinal(cal, cal.epochYear);
  let lo = epoch + Math.min(0, Math.floor(day / base)),
    hi = epoch + Math.max(0, Math.floor(day / base)) + 1;
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (startOfYear(cal, label(cal, mid), base, extra) <= day) lo = mid;
    else hi = mid;
  }
  const year = label(cal, lo);
  let rest = day - startOfYear(cal, year, base, extra);
  for (const s of cal.segments) {
    const length = segmentLength(cal, year, s);
    if (rest < length) return { kind: "civil", year, segment: s.id, day: rest + 1, ...clock };
    rest -= length;
  }
  throw new RangeError("Invalid calendar year length");
}
export function weekdayAt(cal: CalendarDefinition, minutes: number): CalendarName | null {
  const date = minutesToDate(cal, minutes);
  if (cal.kind !== "civil" || date.kind !== "civil") return null;
  const { segment, day } = daysBefore(cal, date.year, date.segment, true);
  if (!segment.inWeek) return null;
  const index = (cal.weekRestartsEachMonth ? 0 : day) + cal.epochWeekday + date.day - 1;
  return cal.weekdays[modulo(index, cal.weekdays.length)];
}
