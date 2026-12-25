import { roundCoordinate } from './coordinates';
import { roundPerWidth, type MapScale } from './scale';

/**
 * The calibration a generated map starts with: its full frame is `width` × `height` in `unit`, and the
 * reference radius is the largest 1/2/5 × 10ⁿ that fits within a quarter of the shorter side.
 * Cities measure in metres, worlds in kilometres (spec §5.4); a GM's later calibration replaces it.
 */
export function generatedScale(width: number, height: number, unit: 'm' | 'km'): MapScale {
  const limit = Math.min(width, height) / 4;
  const step = 10 ** Math.floor(Math.log10(limit));
  const distance = step * (5 * step <= limit ? 5 : 2 * step <= limit ? 2 : 1);
  return { unit, label: null, perWidth: roundPerWidth(width),
    ref: { center: [0.5, 0.5], edge: [roundCoordinate(0.5 + distance / width), 0.5], distance } };
}
