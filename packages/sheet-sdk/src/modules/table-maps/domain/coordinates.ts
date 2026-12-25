/**
 * Map coordinates (ADR 0023 §地圖來源契約): every point a source or a table stores is normalized to
 * the source's frame, `u, v ∈ [0, 1]` from the top left. The frame of an SVG is its viewBox; of a
 * raster or tiled map, its pixel size. The database checks only the unit range, and a sharper
 * base map needs no data migration.
 */

/** `[x, y, width, height]` in the art's own units. */
export type MapFrame = readonly [number, number, number, number];

export interface FramePoint {
  readonly x: number;
  readonly y: number;
}

export interface NormalizedPoint {
  readonly u: number;
  readonly v: number;
}

/** Decimal places a stored coordinate keeps (`NUMERIC(10,9)`; about 4 cm on the Earth). */
export const COORDINATE_PLACES = 9;
const SCALE = 10 ** COORDINATE_PLACES;

export function isUnitCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function isMapFrame(value: unknown): value is MapFrame {
  return Array.isArray(value) && value.length === 4 && value.every((item) => typeof item === "number" && Number.isFinite(item))
    && value[2] > 0 && value[3] > 0;
}

/** A coordinate as the database stores it. */
export function roundCoordinate(value: number): number {
  return Math.round(value * SCALE) / SCALE;
}

/** A point of the art (a viewBox or pixel point) as a stored coordinate; outside the frame stays outside [0, 1]. */
export function toNormalized(frame: MapFrame, point: FramePoint): NormalizedPoint {
  const [x, y, width, height] = frame;
  return { u: roundCoordinate((point.x - x) / width), v: roundCoordinate((point.y - y) / height) };
}

/** A stored coordinate as a point of the art. */
export function fromNormalized(frame: MapFrame, point: NormalizedPoint): FramePoint {
  const [x, y, width, height] = frame;
  return { x: x + point.u * width, y: y + point.v * height };
}

/** The frame string of an SVG viewBox (`"52 98 523 712"`), or null when it is not four numbers with a positive size. */
export function parseViewBox(value: string | null | undefined): MapFrame | null {
  const parts = (value ?? "").trim().split(/[\s,]+/);
  if (parts.length !== 4 || parts.some((part) => !/^-?(?:\d+\.?\d*|\.\d+)$/.test(part))) return null;
  const frame = parts.map(Number) as unknown as MapFrame;
  return isMapFrame(frame) ? frame : null;
}
