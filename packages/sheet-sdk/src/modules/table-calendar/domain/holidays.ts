import { daysBefore, MINUTES_PER_DAY, minutesToDate, segmentLength, weekdayAt } from "./calendar";
import type { CalendarHoliday, CalendarPreset } from "./preset";
import { firstPhaseDay } from "./sky";

/** Date-level observances, not table events. If no season observations are supplied,
 * do not invent an equinox from an Earth date. Undated entries remain in the catalog. */
export function holidaysOn(
  preset: CalendarPreset,
  minutes: number,
  seasonalEvents: readonly string[] = [],
): CalendarHoliday[] {
  const cal = preset.definition,
    date = minutesToDate(cal, minutes);
  if (cal.kind !== "civil" || date.kind !== "civil") return [];
  const segment = cal.segments.find((s) => s.id === date.segment)!;
  const today = Math.floor(minutes / MINUTES_PER_DAY);
  const weekday = weekdayAt(cal, minutes)?.id;
  return preset.holidays.filter(({ rule: r }) => {
    switch (r.kind) {
      case "days":
        return r.segment === segment.id && date.day >= r.first && date.day <= r.last;
      case "festival":
        return r.segment === segment.id;
      case "last-day":
        return segment.kind === "month" && date.day === segmentLength(cal, date.year, segment);
      case "weekday":
        return (
          segment.kind === "month" &&
          (!r.segment || r.segment === segment.id) &&
          weekday === r.weekday &&
          Math.ceil(date.day / cal.weekdays.length) === r.nth
        );
      case "season":
        return r.events.some((event) => seasonalEvents.includes(event));
      case "undated":
        return false;
      case "first-moon": {
        const moon = cal.moons.find((m) => m.id === r.moon)!;
        const scope = r.segment ? cal.segments.find((s) => s.id === r.segment)! : null;
        const matches = (year: number) => {
          const start = daysBefore(cal, year, (scope ?? cal.segments[0]).id).day;
          const length = scope
            ? segmentLength(cal, year, scope)
            : cal.segments.reduce((n, s) => n + segmentLength(cal, year, s), 0);
          const end = firstPhaseDay(moon, r.phase, start);
          return end < start + length && today <= end && today > end - r.endingDays;
        };
        // An observance ending on the first new moon may start in the previous year.
        const next = date.year === -1 && !cal.yearZero ? 1 : date.year + 1;
        return matches(date.year) || (r.endingDays > 1 && matches(next));
      }
    }
  });
}
