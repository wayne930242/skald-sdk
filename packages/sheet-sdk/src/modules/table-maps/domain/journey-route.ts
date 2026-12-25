import { isMapFrame, isUnitCoordinate, type MapFrame } from "./coordinates";
import { radiusInFrame, type ScalePoint } from "./measure-circle";
import { MAX_WAYPOINTS, type Route } from "./route";
import { measureDistance, type ScaleReading } from "./scale";

function fraction(value: number) {
  if (!isUnitCoordinate(value)) throw new RangeError("Expected a route fraction in [0, 1]");
  return value;
}

/** A position is a leg and the fraction of that leg's measured length, even at a self-intersection. */
export function measureJourneyRoute(points: Route, frame: MapFrame, scale: ScaleReading | null) {
  if (!isMapFrame(frame) || points.length < 2 || points.length > MAX_WAYPOINTS) throw new RangeError("Invalid journey route");
  const route = Object.freeze(Array.from(points, p => {
    if (!Array.isArray(p) || p.length !== 2 || !isUnitCoordinate(p[0]) || !isUnitCoordinate(p[1])) throw new RangeError("Invalid waypoint");
    return Object.freeze([p[0], p[1]] as const) satisfies ScalePoint;
  }));
  const ends = [0];
  for (let i = 1; i < route.length; i++) {
    const length = scale ? measureDistance(route[i - 1], route[i], frame, scale) : radiusInFrame(route[i - 1], route[i], frame);
    ends.push(ends[i - 1] + length);
  }
  const totalDistance = ends[ends.length - 1];
  if (!(totalDistance > 0) || !Number.isFinite(totalDistance)) throw new RangeError("Expected a nonzero route length");
  return {
    points: route, unit: scale?.unit ?? ("frame" as const), totalDistance,
    distanceAt: (progress: number) => fraction(progress) * totalDistance,
    progressAtDistance(distance: number) {
      if (!Number.isFinite(distance) || distance < 0 || distance > totalDistance) throw new RangeError("Distance outside journey");
      return distance / totalDistance;
    },
    progressAtPosition(leg: number, part: number) {
      if (!Number.isInteger(leg) || leg < 0 || leg >= route.length - 1) throw new RangeError("Unknown route leg");
      return (ends[leg] + fraction(part) * (ends[leg + 1] - ends[leg])) / totalDistance;
    },
    positionAt(progress: number) {
      const distance = fraction(progress) * totalDistance;
      const end = ends.findIndex((d, i) => i > 0 && d > ends[i - 1] && d >= distance);
      return { leg: end - 1, fraction: (distance - ends[end - 1]) / (ends[end] - ends[end - 1]) };
    },
  };
}
