import type { AtlasCoordinate as Point, AtlasLink, AtlasPoint, AtlasRegion, MapAtlas } from "./atlas";
import type { MapEntries } from "./entries";
import { sourceFrame, type MapSource } from "./source";

/** Coordinates from the SVG reader are absolute; stored polygon coordinates are normalized. */
export type SvgRegionRings = ReadonlyMap<string, readonly (readonly Point[])[]>;
const round = (value: number) => Math.round(value * 10) / 10;

function area(ring: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i], [a, b] = ring[(i + 1) % ring.length];
    sum += x * b - a * y;
  }
  return Math.abs(sum) / 2;
}

function distance([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Iterative Douglas–Peucker; a detailed boundary need not fit the JS call stack. */
function simplifyLine(points: readonly Point[]): Point[] {
  const last = points.length - 1;
  const keep = new Set([0, last]);
  const stack = [[0, last]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let worst = 1.6, at = -1;
    for (let i = start + 1; i < end; i++) {
      const d = distance(points[i], points[start], points[end]);
      if (d > worst) { worst = d; at = i; }
    }
    if (at >= 0) { keep.add(at); stack.push([start, at], [at, end]); }
  }
  return points.filter((_, i) => keep.has(i));
}

function simplifyRing(ring: readonly Point[]): readonly Point[] {
  if (ring.length <= 4) return ring;
  let far = 0, best = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > best) { best = d; far = i; }
  }
  const first = simplifyLine(ring.slice(0, far + 1));
  const second = simplifyLine([...ring.slice(far), ring[0]]);
  const result = [...first.slice(0, -1), ...second.slice(0, -1)];
  return result.length < 3 ? ring : result;
}

type AtlasSource = Pick<MapSource, "asset" | "id" | "links" | "places" | "title"> & { kinds: readonly Pick<MapSource["kinds"][number], "shape" | "id">[] };

export function deriveMapAtlas(source: AtlasSource, entries: MapEntries | null, locale: string, svg?: SvgRegionRings): MapAtlas & { format: "skald/map-atlas/v1" } {
  const [left, top, width, height] = sourceFrame(source);
  const local = ([x, y]: Point): Point => [round(x - left), round(y - top)];
  const scaled = ([x, y]: Point): Point => [round(x * width), round(y * height)];
  const shapes = new Map(source.kinds.map((kind) => [kind.id, kind.shape]));
  const names = new Map(entries?.entries.map((entry) => [entry.id, entry.name]));
  const districts: AtlasRegion[] = [], landmarks: AtlasPoint[] = [];
  for (const { id, kind, anchor, parent, geometry } of source.places) {
    // A localized catalogue controls which names appear. Only catalogue-free sources use ids.
    const name = entries ? names.get(id) : id;
    if (!name) continue;
    const place = { id, name, anchor: scaled(anchor) };
    if (shapes.get(kind) === "point") landmarks.push({ ...place, district: parent ?? null });
    if (shapes.get(kind) !== "region" || !geometry) continue;
    let rings: Point[][];
    if ("polygon" in geometry) rings = [geometry.polygon.map(scaled)];
    else if ("circle" in geometry) {
      const [cx, cy] = geometry.circle.centre, r = geometry.circle.radius * width;
      rings = [Array.from({ length: 32 }, (_, i): Point => [round(cx * width + r * Math.cos(i * Math.PI / 16)), round(cy * height + r * Math.sin(i * Math.PI / 16))])];
    } else {
      const outlines = (svg?.get(geometry.svg) ?? []).filter((ring) => ring.length >= 3);
      const major = outlines.filter((ring) => area(ring) >= 40);
      // Drop slivers around a large region, but never drop the sole outline of a small map.
      rings = (major.length ? major : outlines).map((ring) => simplifyRing(ring).map(local));
    }
    if (rings.length) districts.push({ ...place, rings });
  }
  const links = source.links.flatMap((link): AtlasLink[] => {
    const faction = /^faction:(.+)$/.exec(link.subject)?.[1];
    return faction && (link.role === "hq" || link.role === "turf") ? [{ faction, role: link.role, places: link.places }] : [];
  });
  return { format: "skald/map-atlas/v1", mapId: source.id, title: source.title[locale === "zh-TW" ? "zh-TW" : "en"], width, height, districts, landmarks, links };
}
