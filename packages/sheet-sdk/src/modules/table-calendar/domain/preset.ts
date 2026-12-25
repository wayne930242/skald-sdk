import { z } from "zod";
import { freezeParsed, type Immutable } from "./immutable";
import { named, parseCalendarDefinition } from "./definition";

const id = z.string().min(1);
const day = z.number().int().positive();
const rule = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("days"), segment: id, first: day, last: day }),
  z.object({ kind: z.literal("festival"), segment: id }),
  z.object({ kind: z.literal("last-day") }),
  z.object({ kind: z.literal("weekday"), segment: id.optional(), weekday: id, nth: day }),
  z.object({
    kind: z.literal("first-moon"),
    segment: id.optional(),
    moon: id,
    phase: z.enum(["full", "new"]),
    endingDays: day,
  }),
  z.object({ kind: z.literal("season"), events: z.array(id).min(1) }),
  z.object({ kind: z.literal("undated") }),
]);
const holiday = named.extend({ rule, scope: id.optional() });
export type CalendarHoliday = Immutable<z.infer<typeof holiday>>;
// Built-in display names are tableCalendar.preset.<id> messages.
const preset = z
  .object({
    id,
    definition: z.unknown().transform(parseCalendarDefinition),
    holidays: z.array(holiday),
    sources: z.array(id),
    notice: z.string().optional(),
    // One record per field or field group, not a blanket disclaimer on the whole book.
    assumptions: z.array(z.object({ field: id, source: id, notFromBook: z.literal(true) })),
  })
  .superRefine((p, ctx) => {
    const cal = p.definition;
    const reject = (message: string) => ctx.addIssue({ code: "custom", message });
    if (new Set(p.holidays.map((h) => h.id)).size !== p.holidays.length)
      reject("Duplicate holiday");
    for (const { rule: r } of p.holidays) {
      if (cal.kind !== "civil") {
        reject("Holiday requires a civil calendar");
        break;
      }
      const s =
        "segment" in r && r.segment ? cal.segments.find((s) => s.id === r.segment) : undefined;
      if ("segment" in r && r.segment && !s) reject("Unknown holiday segment");
      if (
        r.kind === "days" &&
        s &&
        (r.first > r.last || r.last > s.days + (cal.leap?.target === s.id ? cal.leap.addDays : 0))
      )
        reject("Invalid holiday days");
      if (r.kind === "festival" && s?.kind !== "festival") reject("Unknown festival");
      if (r.kind === "weekday" && !cal.weekdays.some((w) => w.id === r.weekday))
        reject("Unknown weekday");
      if (r.kind === "first-moon" && !cal.moons.some((m) => m.id === r.moon))
        reject("Unknown moon");
    }
  });
export type CalendarPreset = Immutable<z.infer<typeof preset>>;
export function parseCalendarPreset(input: unknown): CalendarPreset {
  return freezeParsed(preset.parse(input));
}
