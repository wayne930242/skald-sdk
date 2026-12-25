import { roundCoordinate, type MapFrame } from "./coordinates";
import { radiusInFrame, type ScalePoint } from "./measure-circle";
import { measureDistance, type ScaleReading } from "./scale";

/**
 * A measured route (ADR 0029 §旅行時間): waypoints on one map in unit coordinates, local to the
 * viewer like the ruler (decision 9). Pure geometry.
 */
export type Route = readonly ScalePoint[];
export const MAX_WAYPOINTS = 50;

const unit = (n: number) => roundCoordinate(Math.max(0, Math.min(1, n)));
const at = (p: ScalePoint): ScalePoint => [unit(p[0]), unit(p[1])];

/** Adds a waypoint at the end; a full route stays as it is. */
export function addWaypoint(route: Route, point: ScalePoint): Route {
  return route.length >= MAX_WAYPOINTS ? route : [...route, at(point)];
}

export function moveWaypoint(route: Route, index: number, point: ScalePoint): Route {
  if (index < 0 || index >= route.length) return route;
  return route.map((p, i) => (i === index ? at(point) : p));
}

export function removeLastWaypoint(route: Route): Route {
  return route.slice(0, -1);
}

/** The route's length in frame units. */
export function routeLengthInFrame(route: Route, frame: MapFrame): number {
  let total = 0;
  for (let i = 1; i < route.length; i++) total += radiusInFrame(route[i - 1], route[i], frame);
  return total;
}

/** The route's length in the map's scale unit. */
export function routeDistance(route: Route, frame: MapFrame, scale: ScaleReading): number {
  let total = 0;
  for (let i = 1; i < route.length; i++) total += measureDistance(route[i - 1], route[i], frame, scale);
  return total;
}
