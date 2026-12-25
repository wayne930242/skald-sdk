import type { Rect } from './map-camera';
import { roundCoordinate, type MapFrame } from './coordinates';

export type ScalePoint = readonly [number, number];
export interface MeasureCircle { readonly center: ScalePoint; readonly edge: ScalePoint }
export type CircleHandle = keyof MeasureCircle;
export const INITIAL_CIRCLE: MeasureCircle = { center: [0.4, 0.5], edge: [0.6, 0.5] };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** When reopening far from the previous measurement, put both handles on visible art. */
export function visibleCircle(circle: MeasureCircle, frame: MapFrame, view: Rect): MeasureCircle {
  const u = (x: number) => clamp((x - frame[0]) / frame[2], 0, 1);
  const v = (y: number) => clamp((y - frame[1]) / frame[3], 0, 1);
  const left = u(view.x), right = u(view.x + view.width), top = v(view.y), bottom = v(view.y + view.height);
  if ([circle.center, circle.edge].every(([x,y]) => x >= left && x <= right && y >= top && y <= bottom)) return circle;
  const y = roundCoordinate((top + bottom) / 2);
  return { center: [roundCoordinate((left + right) / 2), y], edge: [roundCoordinate(left + (right - left) * 0.75), y] };
}

export function radiusInFrame(a: ScalePoint, b: ScalePoint, frame: MapFrame): number {
  return Math.hypot((a[0] - b[0]) * frame[2], (a[1] - b[1]) * frame[3]);
}

/** Both handles stay on the map. When translating at a boundary, keep the radius and direction. */
export function moveHandle(circle: MeasureCircle, handle: CircleHandle, point: ScalePoint): MeasureCircle {
  const { center, edge } = circle;
  if (handle === 'edge') return { center, edge: [roundCoordinate(clamp(point[0], 0, 1)), roundCoordinate(clamp(point[1], 0, 1))] };
  const delta = (i: 0 | 1) => clamp(point[i] - center[i], -Math.min(center[i], edge[i]), 1 - Math.max(center[i], edge[i]));
  const dx = delta(0), dy = delta(1);
  const translate = (p: ScalePoint): ScalePoint => [roundCoordinate(p[0] + dx), roundCoordinate(p[1] + dy)];
  return { center: translate(center), edge: translate(edge) };
}
