import type { ClockKind } from "./clock";

/** A segment's arc, in turns clockwise from 12 o'clock (0 = 12:00, 0.25 = 3:00). */
export interface SegmentArc {
  readonly start: number;
  readonly end: number;
}

export const PROGRESS_SEGMENTS = { min: 2, max: 12, presets: [4, 6, 8] } as const;
export const TUG_RANGE = { min: 1, max: 12, presets: [3, 4, 5] } as const;
export const COUNTDOWN_SEGMENTS = 6;

/**
 * A six-segment countdown: 12–3, 3–6, 6–9, then an hour each to 10, 11 and midnight.
 * The last three are the "inevitable" zone.
 */
const COUNTDOWN_HOURS = [0, 3, 6, 9, 10, 11, 12] as const;
export const COUNTDOWN_INEVITABLE_FROM = 3;

export function segmentArcs(kind: ClockKind, segments: number): SegmentArc[] {
  if (kind === "countdown") {
    return COUNTDOWN_HOURS.slice(0, -1).map((hour, index) => ({
      start: hour / 12,
      end: COUNTDOWN_HOURS[index + 1] / 12,
    }));
  }
  const count = Math.max(1, Math.floor(segments));
  return Array.from({ length: count }, (_, index) => ({ start: index / count, end: (index + 1) / count }));
}

/** The countdown hour a segment ends at (3, 6, 9, 10, 11, 12). */
export function countdownHour(index: number): number {
  return COUNTDOWN_HOURS[Math.min(Math.max(index, 0), COUNTDOWN_HOURS.length - 2) + 1];
}

export function isInevitable(kind: ClockKind, index: number): boolean {
  return kind === "countdown" && index >= COUNTDOWN_INEVITABLE_FROM;
}

export function valueRange(kind: ClockKind, segments: number): { readonly min: number; readonly max: number } {
  return kind === "tug" ? { min: -segments, max: segments } : { min: 0, max: segments };
}

export function clampValue(kind: ClockKind, segments: number, value: number): number {
  const { min, max } = valueRange(kind, segments);
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** Full for a pie; for a tug-of-war bar, one side reached its end. */
export function isFull(kind: ClockKind, segments: number, value: number): boolean {
  return kind === "tug" ? Math.abs(value) === segments : value === segments;
}

/** The side a tug-of-war bar was pushed all the way to: `a` at -N, `b` at +N. */
export function tugWinner(segments: number, value: number): "a" | "b" | null {
  if (value <= -segments) return "a";
  if (value >= segments) return "b";
  return null;
}

/** Valid segment count for a new or edited clock of this kind. */
export function isValidSegments(kind: ClockKind, segments: number): boolean {
  if (!Number.isInteger(segments)) return false;
  if (kind === "countdown") return segments === COUNTDOWN_SEGMENTS;
  if (kind === "tug") return segments >= TUG_RANGE.min && segments <= TUG_RANGE.max;
  return segments >= PROGRESS_SEGMENTS.min && segments <= PROGRESS_SEGMENTS.max;
}
