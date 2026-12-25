import type { Rect } from "./map-camera";
import { measureDistance, type ScaleReading, type ScaleUnit } from "./scale";

interface ScaleBar {
  readonly value: number;
  readonly unit: ScaleUnit;
  readonly widthPx: number;
}

/** Largest 1/2/5 step that fits at the view centre. `scale` is CSS pixels per art unit. */
export function scaleBar(reading: ScaleReading | null, city: Rect, visible: Rect, scale: number, maxPx: number): ScaleBar | null {
  if (!reading) return null;
  const framePx = city.width * scale;
  let capacity = reading.perWidth * maxPx / framePx;
  if (reading.kind === "geodesic") {
    const span = maxPx / framePx;
    // Sample the ruler across the centre, in the whole art's frame even inside a play area.
    const u = (visible.x + visible.width / 2 - city.x) / city.width;
    const v = (visible.y + visible.height / 2 - city.y) / city.height;
    capacity = measureDistance([u - span / 2, v], [u + span / 2, v],
      [city.x, city.y, city.width, city.height], reading);
  }
  if (!(capacity > 0) || !Number.isFinite(capacity)) return null;
  const decade = 10 ** Math.floor(Math.log10(capacity));
  const step = capacity >= 5 * decade ? 5 * decade : capacity >= 2 * decade ? 2 * decade : decade;
  const widthPx = Math.min(maxPx, step * maxPx / capacity);
  return reading.kind === "geodesic" && step < 1
    ? { value: step * 1000, unit: "m", widthPx }
    : { value: step, unit: reading.unit, widthPx };
}
