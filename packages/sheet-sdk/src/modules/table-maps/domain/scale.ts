import { isUnitCoordinate, roundCoordinate, type MapFrame } from './coordinates';
import { radiusInFrame, type MeasureCircle, type ScalePoint } from './measure-circle';

import { equatorialWidthKm, haversineKm, unprojectMercator } from './projection';
import { SOURCE_SCALE_UNITS, type MapProjection, type SourceMetric, type SourceScale } from './source-model';

export const SCALE_UNITS = [...SOURCE_SCALE_UNITS, 'custom'] as const;
export type ScaleUnit = typeof SCALE_UNITS[number];
export interface CalibrationRef extends MeasureCircle { readonly distance: number }
export type MapScale = ({ readonly unit: 'custom'; readonly label: string } | { readonly unit: Exclude<ScaleUnit, 'custom'>; readonly label: null }) & {
  readonly perWidth: number; readonly ref: CalibrationRef;
};
export type ScaleSetting = MapScale | { readonly unit: null; readonly label: null; readonly perWidth: null; readonly ref: null };
export const CLEARED_SCALE = { unit: null, label: null, perWidth: null, ref: null } as const;
const metres = { ft: 0.3048, m: 1, km: 1000, mi: 1609.344 };
export function convertDistance(n: number, from: keyof typeof metres, to: keyof typeof metres): number {
  return n * metres[from] / metres[to];
}
export type ScaleReading =
  | (MapScale & { readonly kind: 'planar'; readonly origin: 'table' })
  | (SourceScale & { readonly kind: 'planar'; readonly origin: 'source'; readonly label: null })
  | { readonly kind: 'geodesic'; readonly origin: 'source'; readonly unit: 'km'; readonly label: null; readonly perWidth: number; readonly projection: MapProjection };

/** A projected frame has no uniform planar scale: even an older calibration cannot override it. */
export function effectiveScale(row: MapScale | null | undefined, source: SourceMetric | null): ScaleReading | null {
  if (source?.projection) return { kind: 'geodesic', origin: 'source', unit: 'km', label: null,
    perWidth: equatorialWidthKm(source.projection), projection: source.projection };
  if (row) return { ...row, origin: 'table', kind: 'planar' };
  if (source?.scale) return { ...source.scale, origin: 'source', kind: 'planar', label: null };
  return null;
}

export function measureDistance(a: ScalePoint, b: ScalePoint, frame: MapFrame, reading: ScaleReading): number {
  if (reading.kind === 'planar') return distanceInUnit(a, b, frame, reading);
  const p = reading.projection;
  return haversineKm(unprojectMercator(p, a), unprojectMercator(p, b), p.radiusKm);
}

export function distanceInUnit(a: ScalePoint, b: ScalePoint, frame: MapFrame, scale: Pick<MapScale, 'perWidth'>): number {
  return radiusInFrame(a, b, frame) / frame[2] * scale.perWidth;
}
/** Decimal places a stored perWidth keeps (`scale_per_width NUMERIC(16,6)`): a distance, not a coordinate. */
const PER_WIDTH_SCALE = 10 ** 6;
export const roundPerWidth = (value: number): number => Math.round(value * PER_WIDTH_SCALE) / PER_WIDTH_SCALE;
export function perWidthFromCalibration(a: ScalePoint, b: ScalePoint, frame: MapFrame, distance: number): number | null {
  const width = roundPerWidth(distance / (radiusInFrame(a, b, frame) / frame[2]));
  return Number.isFinite(width) && width > 0 && width < 1e10 ? width : null;
}
const point = (p: unknown): p is ScalePoint => Array.isArray(p) && p.length === 2 && p.every(n => isUnitCoordinate(n) && n === roundCoordinate(n));
const object = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export function isScaleSetting(x: unknown): x is ScaleSetting {
  return isMapScale(x) || (object(x) && x.unit === null && x.label === null && x.perWidth === null && x.ref === null);
}
export function isMapScale(x: unknown): x is MapScale {
  if (!object(x) || !SCALE_UNITS.some(u => u === x.unit) || typeof x.perWidth !== 'number' || !(x.perWidth > 0 && x.perWidth < 1e10)) return false;
  if (x.unit === 'custom' ? typeof x.label !== 'string' || !x.label.trim() || [...x.label].length > 12 : x.label !== null) return false;
  const ref = x.ref;
  return object(ref) && point(ref.center) && point(ref.edge) && (ref.center[0] !== ref.edge[0] || ref.center[1] !== ref.edge[1]) && typeof ref.distance === 'number' && Number.isFinite(ref.distance) && ref.distance > 0;
}
