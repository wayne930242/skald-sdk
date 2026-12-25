/**
 * Place labels that stay legible on a crowded raster map (a generated city): each label is drawn at
 * a fixed screen size, and one that would overlap a label of higher priority is left out until
 * the map is zoomed in far enough to fit both. Priority: a pinned place (the selected one), then
 * polygons before circles before dots, larger areas first, then the given order. Pure geometry in
 * the art's own units; no React or browser.
 */
import type { BoardPoint, Rect } from "./map-camera";
import type { PlaceOutline } from "./source-places";

export interface LabelPlace {
  readonly id: string;
  readonly name: string;
  readonly anchor: BoardPoint;
  readonly outline?: PlaceOutline | null;
}

/** Screen pixels of a label's text when labels are thinned. */
export const LABEL_PX = 13;

/** Wide (CJK, full-width) characters take a whole em; others about 0.6. */
const advance = (char: string) => (char.codePointAt(0) ?? 0) >= 0x2e80 ? 1 : 0.6;

/** Dot labels sit above the symbol instead of hiding it. */
export const labelOffset = (place: LabelPlace, scale: number, px = LABEL_PX) => place.outline ? 0 : -px / scale;

/** The label's box around its anchor, in art units, at `scale` CSS px per art unit. */
export function labelBox(place: LabelPlace, scale: number, px = LABEL_PX): Rect {
  const font = px / scale;
  const width = ([...place.name].reduce((sum, char) => sum + advance(char), 0) + 0.6) * font;
  const height = 1.4 * font;
  return { x: place.anchor.x - width / 2, y: place.anchor.y + labelOffset(place, scale, px) - height / 2, width, height };
}

/** A polygon's area (shoelace) or a circle's, in square art units; 0 for a dot. */
export function outlineArea(outline: PlaceOutline | null | undefined): number {
  if (!outline) return 0;
  if (outline.kind === "circle") return Math.PI * outline.radius ** 2;
  let twice = 0;
  outline.points.forEach((point, index) => {
    const next = outline.points[(index + 1) % outline.points.length];
    twice += point.x * next.y - next.x * point.y;
  });
  return Math.abs(twice) / 2;
}

const rank = (outline: PlaceOutline | null | undefined) => outline?.kind === "polygon" ? 0 : outline?.kind === "circle" ? 1 : 2;
export const containsAnchor = (r: Rect, p: BoardPoint) => p.x >= r.x && p.y >= r.y && p.x <= r.x + r.width && p.y <= r.y + r.height;
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The ids whose labels to draw at `scale` CSS px per art unit, highest priority first. */
export function declutterLabels(places: Iterable<LabelPlace>, scale: number, { px = LABEL_PX, pinned = null, visible }: {
  px?: number; pinned?: string | null; visible?: Rect;
} = {}): string[] {
  const order = [...places].filter(p => !visible || containsAnchor(visible, p.anchor)).map((place, index) => ({ place, index, area: outlineArea(place.outline) }))
    .sort((a, b) => Number(b.place.id === pinned) - Number(a.place.id === pinned)
      || rank(a.place.outline) - rank(b.place.outline) || b.area - a.area || a.index - b.index);
  const taken: Rect[] = [];
  const shown: string[] = [];
  for (const { place } of order) {
    const box = labelBox(place, scale, px);
    if (place.id !== pinned && taken.some((other) => overlaps(box, other))) continue;
    taken.push(box);
    shown.push(place.id);
  }
  return shown;
}

/**
 * The box around every place's outline (its anchor without one), grown on each side by `margin`
 * times its longer side and kept inside `city`; null without places.
 */
export function placesBounds(places: Iterable<LabelPlace>, city: Rect, margin = 0.08): Rect | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number, r = 0) => {
    x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
  };
  for (const place of places) {
    const outline = place.outline;
    if (outline?.kind === "polygon") outline.points.forEach((point) => add(point.x, point.y));
    else if (outline?.kind === "circle") add(outline.centre.x, outline.centre.y, outline.radius);
    else add(place.anchor.x, place.anchor.y);
  }
  if (!Number.isFinite(x0)) return null;
  const grow = margin * Math.max(x1 - x0, y1 - y0);
  const left = Math.max(city.x, x0 - grow), top = Math.max(city.y, y0 - grow);
  const right = Math.min(city.x + city.width, x1 + grow), bottom = Math.min(city.y + city.height, y1 + grow);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
