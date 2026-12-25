import { COORDINATE_PLACES, roundCoordinate } from "./coordinates";
import type { Rect } from "./map-camera";
import type { TableMapRow } from "./view";

/** Centre and visible extent as fractions of the map, including space beyond its edges. */
export interface ViewFrame {
  readonly u: number;
  readonly v: number;
  readonly w: number;
  readonly h: number;
}

export interface StoredView extends ViewFrame { readonly setAt: string }

const minExtent = 10 ** -COORDINATE_PLACES;
const maxExtent = 1000;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const decimal = (n: unknown, min: number, max: number) =>
  typeof n === "number" && n >= min && n <= max && n === roundCoordinate(n);

export function isViewFrame(value: unknown): value is ViewFrame {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const f = value as Record<string, unknown>;
  return Object.keys(f).length === 4 && ["u", "v", "w", "h"].every((k) => Object.hasOwn(f, k))
    && decimal(f.u, 0, 1) && decimal(f.v, 0, 1) && decimal(f.w, minExtent, maxExtent) && decimal(f.h, minExtent, maxExtent);
}

const instant = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.(\d{1,6}))?(?:Z|[+-]\d\d:\d\d)$/;

export function parseStoredView(value: unknown): StoredView {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("bad broadcast view");
  const { setAt, ...frame } = value as Record<string, unknown>;
  if (!isViewFrame(frame) || typeof setAt !== "string" || !instant.test(setAt) || !Number.isFinite(Date.parse(setAt))) {
    throw new Error("bad broadcast view");
  }
  return { ...frame, setAt };
}

export function captureView(city: Rect, visible: Rect): ViewFrame {
  return {
    u: clamp(roundCoordinate((visible.x + visible.width / 2 - city.x) / city.width), 0, 1),
    v: clamp(roundCoordinate((visible.y + visible.height / 2 - city.y) / city.height), 0, 1),
    w: clamp(roundCoordinate(visible.width / city.width), minExtent, maxExtent),
    h: clamp(roundCoordinate(visible.height / city.height), minExtent, maxExtent),
  };
}

export function viewRect(city: Rect, view: ViewFrame): Rect {
  const width = view.w * city.width, height = view.h * city.height;
  return { x: city.x + view.u * city.width - width / 2, y: city.y + view.v * city.height - height / 2, width, height };
}

/**
 * Whether `setAt` instant `a` is later than `b`. Date.parse compares offsets correctly but drops
 * the last three PostgreSQL fractional digits.
 */
export function newer(a: string, b: string): boolean {
  const difference = Date.parse(a) - Date.parse(b);
  const fraction = (s: string) => (instant.exec(s)?.[1] ?? "").padEnd(6, "0");
  return difference !== 0 ? difference > 0 : fraction(a) > fraction(b);
}

export function latestView(rows: readonly TableMapRow[]): { mapId: string; view: ViewFrame; setAt: string } | null {
  let latest = null;
  for (const row of rows) {
    if (row.locked || row.archivedAt || !row.view || (latest && !newer(row.view.setAt, latest.setAt))) continue;
    const { setAt, ...view } = row.view;
    latest = { mapId: row.id, view, setAt };
  }
  return latest;
}
