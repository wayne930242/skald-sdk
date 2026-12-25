import { addMinutes, minutesToDate, setMinutes } from "./calendar";
import type { CalendarDefinition } from "./definition";

/** The session supplies the measured-map schedule; the calendar needs no map types or rules. */
export interface JourneyTime {
  at(progress: number): { readonly elapsedMinutes: number; readonly nights: number | null };
  progressAtElapsed(minutes: number): number;
}
export interface JourneySegment {
  readonly from: number;
  readonly to: number;
  readonly startMinute: number;
  readonly durationMinutes: number;
}
export interface JourneyMilestone {
  readonly name: string;
  /** Fraction of route length, not the waypoint index. */
  readonly progress: number;
}

function progress(value: number) {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError("Progress outside journey");
  return value;
}

export function manualJourneyTime(totalMinutes: number): JourneyTime {
  if (setMinutes(totalMinutes) <= 0) throw new RangeError("Expected a positive journey duration");
  return {
    at: value => ({ elapsedMinutes: Math.round(progress(value) * totalMinutes), nights: null }),
    progressAtElapsed(minutes) {
      if (setMinutes(minutes) < 0 || minutes > totalMinutes) throw new RangeError("Time outside journey");
      return minutes / totalMinutes;
    },
  };
}

export const MAX_JOURNEY_MILESTONES = 20;
export function journeyMilestones(milestones: readonly JourneyMilestone[] = []) {
  if (milestones.length > MAX_JOURNEY_MILESTONES) throw new RangeError("Too many milestones");
  const ordered = Object.freeze(Array.from(milestones, stop => {
    const name = stop.name.trim();
    if (!name) throw new RangeError("Expected a milestone name");
    return Object.freeze({ name, progress: progress(stop.progress) });
  }).sort((a, b) => a.progress - b.progress));
  return {
    ordered,
    next(value: number) {
      progress(value);
      return ordered.find(stop => stop.progress > value) ?? null;
    },
    snap(value: number, tolerance: number) {
      progress(value);
      progress(tolerance);
      let nearest = value, gap = Infinity;
      for (const stop of ordered) {
        const delta = Math.abs(stop.progress - value);
        if (delta === 0) return value;
        // Slider decimals can differ by an ulp at the threshold or an equal-distance tie.
        if (tolerance > 0 && delta <= tolerance + Number.EPSILON && delta < gap - Number.EPSILON) {
          nearest = stop.progress;
          gap = delta;
        }
      }
      return nearest;
    },
  };
}

/** Pure preview: take a value snapshot, never set the table clock or subtract time on correction. */
export function previewJourneyMove(time: JourneyTime, startMinute: number, from: number, to: number) {
  const before = time.at(progress(from));
  const after = time.at(progress(to));
  const durationMinutes = to > from ? after.elapsedMinutes - before.elapsedMinutes : 0;
  if (durationMinutes < 0) throw new RangeError("Travel time must increase with progress");
  const segment: JourneySegment = { from, to, startMinute, durationMinutes };
  const nights = after.nights === null || before.nights === null ? null : Math.max(0, after.nights - before.nights);
  return { segment, nights };
}

export function previewJourneySegment(calendar: CalendarDefinition, time: JourneyTime, startMinute: number, from: number, to: number) {
  const preview = previewJourneyMove(time, startMinute, from, to);
  const arrivalMinute = addMinutes(startMinute, preview.segment.durationMinutes);
  return { ...preview, arrivalMinute, arrivalDate: minutesToDate(calendar, arrivalMinute) };
}
