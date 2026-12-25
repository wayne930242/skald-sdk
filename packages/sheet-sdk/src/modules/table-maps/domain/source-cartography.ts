import { isUnitCoordinate, type MapFrame } from './coordinates';
import { projectionAspect } from './projection';
import { SOURCE_SCALE_UNITS, type MapHome, type MapProjection, type SourceMetric, type SourceScale } from './source-model';
import { Collector, isObject, localized } from './source-parts';

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const scaleUnit = (u: unknown): u is SourceScale['unit'] => SOURCE_SCALE_UNITS.some(unit => u === unit);

function readScale(raw: unknown, out: Collector): SourceScale | undefined {
  if (!isObject(raw) || !scaleUnit(raw.unit) || !finite(raw.perWidth) || raw.perWidth <= 0) {
    out.add('/scale', 'invalid');
    return;
  }
  for (const key of Object.keys(raw)) if (!['unit', 'perWidth', 'note'].includes(key)) out.add(`/scale/${key}`, 'unknown_property');
  const note = raw.note === undefined ? null : localized(raw.note, '/scale/note', out);
  return { unit: raw.unit, perWidth: raw.perWidth, ...(note ? { note } : {}) };
}

function readProjection(raw: unknown, frame: MapFrame | null, out: Collector): MapProjection | undefined {
  if (!isObject(raw) || raw.kind !== 'web-mercator') {
    out.add('/projection', 'invalid');
    return;
  }
  const { west, east, north, south, radiusKm } = raw;
  if (!finite(west) || !finite(east) || west < -180 || east <= west || east - west > 360
    || !finite(north) || !finite(south) || south < -85.0511 || north > 85.0511 || north <= south
    || !finite(radiusKm) || radiusKm <= 0) {
    out.add('/projection', 'out_of_range');
    return;
  }
  for (const key of Object.keys(raw)) {
    if (!['kind', 'west', 'east', 'north', 'south', 'radiusKm'].includes(key)) out.add(`/projection/${key}`, 'unknown_property');
  }
  const projection: MapProjection = { kind: raw.kind, west, east, north, south, radiusKm };
  if (frame && Math.abs((frame[2] / frame[3]) / projectionAspect(projection) - 1) > 0.005) out.add('/projection', 'projection_mismatch');
  return projection;
}

export function sourceMetric(raw: Record<string, unknown>, frame: MapFrame | null, out: Collector): SourceMetric {
  if (raw.projection !== undefined) {
    if (raw.scale !== undefined) out.add('/scale', 'invalid');
    const projection = readProjection(raw.projection, frame, out);
    return projection ? { projection } : {};
  }
  if (raw.scale === undefined) return {};
  const scale = readScale(raw.scale, out);
  return scale ? { scale } : {};
}

export function homeRect(raw: unknown, out: Collector): MapHome | undefined {
  if (raw === undefined) return;
  if (Array.isArray(raw) && raw.length === 4 && raw.every(isUnitCoordinate)) {
    const [u0, v0, u1, v1] = raw;
    if (u0 < u1 && v0 < v1) return [u0, v0, u1, v1];
  }
  out.add('/home', 'out_of_range');
}
