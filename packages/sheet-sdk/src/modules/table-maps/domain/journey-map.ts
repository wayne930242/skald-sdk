import type { MapFrame } from "./coordinates";
import { measureJourneyRoute } from "./journey-route";
import type { ScalePoint } from "./measure-circle";
import type { Route } from "./route";
import type { ScaleReading } from "./scale";

/** A named point of the route as a fraction of its measured length (ADR 0035 §路線與里程碑). */
export interface RouteMilestone {
  readonly name: string;
  readonly progress: number;
}

const clamp = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * Where a journey stands on its route: the point at `progress` (by measured length, as the
 * advance counts it), the part travelled and the part ahead, and the route's length in the map's
 * unit (frame units without a scale). Null for a route the map cannot measure.
 */
export function journeyTrack(points: Route, frame: MapFrame, scale: ScaleReading | null, progress: number) {
  let measured: ReturnType<typeof measureJourneyRoute>;
  try { measured = measureJourneyRoute(points, frame, scale); } catch { return null; }
  const done = clamp(progress);
  const { leg, fraction } = measured.positionAt(done);
  const a = points[leg], b = points[leg + 1];
  const at: ScalePoint = [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
  return {
    at,
    travelled: [...points.slice(0, leg + 1), at] as Route,
    ahead: [at, ...points.slice(leg + 1)] as Route,
    progress: done,
    totalDistance: measured.totalDistance,
    unit: measured.unit,
  };
}

/**
 * The waypoints the planner named, as milestones: each at the fraction of the route's measured
 * length where it stands (the last at the end). Names are trimmed; unnamed ones are left out.
 * Null for a route the map cannot measure.
 */
export function waypointMilestones(points: Route, frame: MapFrame, scale: ScaleReading | null,
  named: readonly { readonly index: number; readonly name: string }[]): RouteMilestone[] | null {
  let measured: ReturnType<typeof measureJourneyRoute>;
  try { measured = measureJourneyRoute(points, frame, scale); } catch { return null; }
  const last = points.length - 1;
  return [...named]
    .filter((item) => Number.isInteger(item.index) && item.index >= 0 && item.index <= last && item.name.trim())
    .sort((a, b) => a.index - b.index)
    .map((item) => ({
      name: item.name.trim(),
      progress: item.index === last ? 1 : Math.min(1, measured.progressAtPosition(item.index, 0)),
    }));
}
