import { minutesToDate, weekdayAt } from "./calendar";
import type { CalendarDefinition, CalendarName } from "./definition";

/** The host owns vocabulary and ordering (including punctuation, era and festival spelling). */
export interface CalendarFormatter {
  name: (item: CalendarName) => string;
  date: (parts: {
    year: number;
    era: string;
    segment: string;
    day: number;
    festival: boolean;
  }) => string;
  relativeDay: (day: number) => string;
}
export function formatGameTime(cal: CalendarDefinition, minutes: number, names: CalendarFormatter) {
  const parts = minutesToDate(cal, minutes);
  let date: string;
  if (parts.kind === "civil" && cal.kind === "civil") {
    const segment = cal.segments.find((s) => s.id === parts.segment)!;
    date = names.date({
      year: parts.year,
      era: cal.era,
      segment: names.name(segment),
      day: parts.day,
      festival: segment.kind === "festival",
    });
  } else date = names.relativeDay(parts.day);
  const weekday = weekdayAt(cal, minutes);
  const period =
    [...cal.periods].reverse().find((p) => parts.hour >= p.fromHour) ??
    cal.periods[cal.periods.length - 1];
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date,
    weekday: weekday && names.name(weekday),
    period: names.name(period),
    time: `${pad(parts.hour)}:${pad(parts.minute)}`,
  };
}
