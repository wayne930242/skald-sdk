import { z } from "zod";
import { freezeParsed, type Immutable } from "./immutable";

const key = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
export const named = z.object({ id: key, name: z.string().trim().min(1).max(120) });
export type CalendarName = z.infer<typeof named>;
const integer = z.number().int();
const days = integer.min(1).max(1000);
const moon = named.extend({
  cycleDays: z
    .number()
    .min(1)
    .max(10000)
    .refine((value) => Number.isSafeInteger(value * 1440)),
  newMoonMinutes: integer,
});
export type CalendarMoon = z.infer<typeof moon>;
const unique = (rows: CalendarName[]) => new Set(rows.map((row) => row.id)).size === rows.length;
const common = {
  v: z.literal(1),
  periods: z
    .array(named.extend({ fromHour: integer.min(0).max(23) }))
    .min(1)
    .max(24)
    .refine(
      (rows) => unique(rows) && rows.every((r, i) => i === 0 || rows[i - 1].fromHour < r.fromHour),
      "Periods must be unique and ordered",
    ),
  moons: z.array(moon).max(12).refine(unique),
};
const leapTarget = { target: key, addDays: days };
const leap = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("every"), every: integer.min(1).max(10000), ...leapTarget }),
  z.object({ kind: z.literal("gregorian"), ...leapTarget }),
]);
const segment = named.extend({
  kind: z.enum(["month", "festival"]),
  days: integer.min(0).max(1000),
  inWeek: z.boolean(),
});
const civil = z.object({
  ...common,
  kind: z.literal("civil"),
  epochYear: integer.min(-1000000).max(1000000),
  era: z.string().max(40),
  yearZero: z.boolean(),
  segments: z.array(segment).min(1).max(48).refine(unique),
  leap: leap.nullable(),
  weekdays: z.array(named).min(1).max(14).refine(unique),
  epochWeekday: integer.nonnegative(),
  weekRestartsEachMonth: z.boolean(),
});
const definition = z
  .discriminatedUnion("kind", [civil, z.object({ ...common, kind: z.literal("relative") })])
  .superRefine((cal, ctx) => {
    if (cal.kind === "relative") return;
    const reject = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!cal.yearZero && cal.epochYear === 0) reject("No year zero");
    if (cal.epochWeekday >= cal.weekdays.length) reject("Weekday outside week");
    const months = cal.segments.filter((s) => s.kind === "month");
    if (!months.length || months.length > 24 || months.some((s) => !s.days || !s.inWeek))
      reject("Expected 1–24 months in the week");
    if (cal.leap && !cal.segments.some((s) => s.id === cal.leap!.target))
      reject("Unknown leap target");
    if (cal.segments.some((s) => !s.days && s.id !== cal.leap?.target))
      reject("Empty segment in every year");
  });
export type CalendarDefinition = Immutable<z.infer<typeof definition>>;
export type CivilCalendar = Extract<CalendarDefinition, { kind: "civil" }>;
export type CalendarSegment = CivilCalendar["segments"][number];

/** Validate and detach a v1 definition at the input boundary, before doing date arithmetic. */
export function parseCalendarDefinition(input: unknown): CalendarDefinition {
  if (new TextEncoder().encode(JSON.stringify(input)).length > 16384)
    throw new RangeError("Calendar exceeds 16 KiB");
  return freezeParsed(definition.parse(input));
}
