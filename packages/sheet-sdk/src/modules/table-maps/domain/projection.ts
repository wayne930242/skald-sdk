import type { ScalePoint } from './measure-circle';
import type { MapProjection } from './source-model';

export type LonLat = readonly [longitude: number, latitude: number];
const radians = Math.PI / 180;
const mercatorY = (latitude: number) => Math.asinh(Math.tan(latitude * radians));
const longitudeSpan = (p: MapProjection) => (p.east - p.west) * radians;

export function projectionAspect(p: MapProjection): number {
  return longitudeSpan(p) / (mercatorY(p.north) - mercatorY(p.south));
}

export function equatorialWidthKm(p: MapProjection): number {
  return p.radiusKm * longitudeSpan(p);
}

/** Normalized art coordinates, with v increasing southward. */
export function projectMercator(p: MapProjection, [lon, lat]: LonLat): ScalePoint {
  const top = mercatorY(p.north);
  return [(lon - p.west) / (p.east - p.west), (top - mercatorY(lat)) / (top - mercatorY(p.south))];
}

export function unprojectMercator(p: MapProjection, [u, v]: ScalePoint): LonLat {
  const top = mercatorY(p.north);
  return [p.west + u * (p.east - p.west), Math.atan(Math.sinh(top - v * (top - mercatorY(p.south)))) / radians];
}

/** Shortest surface distance on a sphere; clamp roundoff at antipodal points. */
export function haversineKm([lon1, lat1]: LonLat, [lon2, lat2]: LonLat, radiusKm: number): number {
  const h = Math.sin((lat2 - lat1) * radians / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin((lon2 - lon1) * radians / 2) ** 2;
  return radiusKm * (2 * Math.asin(Math.sqrt(Math.min(1, h))));
}
