import { containsAnchor } from "./label-layout";
import { distance, type BoardPoint, type Rect } from "./map-camera";
import { searchKey, type SearchCandidate } from "./place-search";
import type { MapProjection } from "./source-model";
import { poiIcon, type VectorLanguage } from "./vector-landmark";
import { boardToLonLat, lonLatToBoard } from "./vector-view";

type Position = readonly number[];
type Line = readonly Position[];
interface TileFeature {
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: { type: "Point"; coordinates: Position } | { type: "LineString"; coordinates: Line }
    | { type: "MultiLineString"; coordinates: readonly Line[] }
    | { type: "MultiPoint" | "Polygon" | "MultiPolygon" | "GeometryCollection" };
}

/** Clip to the screen before choosing a point. Both endpoints can lie in the tile's offscreen margin. */
function streetPoint(lines: readonly Line[], project: (position: Position) => BoardPoint, view: Rect) {
  const centre = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
  let best: BoardPoint | null = null;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = project(line[i - 1]), b = project(line[i]);
      let start = 0, end = 1;
      for (const axis of ["x", "y"] as const) {
        const delta = b[axis] - a[axis];
        const min = view[axis], max = min + (axis === "x" ? view.width : view.height);
        if (!delta) {
          if (a[axis] < min || a[axis] > max) end = -1;
        } else {
          const t1 = (min - a[axis]) / delta, t2 = (max - a[axis]) / delta;
          start = Math.max(start, Math.min(t1, t2));
          end = Math.min(end, Math.max(t1, t2));
        }
      }
      if (end < start) continue;
      const t = (start + end) / 2;
      const point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (!best || distance(point, centre) < distance(best, centre)) best = point;
    }
  }
  return best;
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function tileCandidates(features: readonly TileFeature[], layer: "places" | "pois" | "roads", query: string,
  language: VectorLanguage, projection: MapProjection, bounds: Rect, visible: Rect, normalize = searchKey): SearchCandidate[] {
  const needle = normalize(query);
  const project = ([lon, lat]: Position) => lonLatToBoard(projection, bounds, [lon, lat]);
  const candidates: SearchCandidate[] = [];
  for (const feature of features) {
    const p = feature.properties;
    const name = text(p[`name:${language}`]) || text(p.name);
    if (!name) continue;
    const aliases = [p.name, p["name:zh-Hant"], p["name:zh"], p["name:en"], p["name:ja"]].map(text).filter(label => label && label !== name);
    // Querying a raw tile decodes geometry lazily. Don't unpack every street on each keystroke.
    if (!normalize(name).includes(needle) && !aliases.some(label => normalize(label).includes(needle))) continue;
    const g = feature.geometry;
    const at = g.type === "Point" ? project(g.coordinates)
      : g.type === "LineString" ? streetPoint([g.coordinates], project, visible)
      : g.type === "MultiLineString" ? streetPoint(g.coordinates, project, visible) : null;
    if (!at || !containsAnchor(visible, at)) continue;
    const [lon, lat] = boardToLonLat(projection, bounds, at);
    const kind = layer === "roads" ? "street" : layer === "pois" ? (p.kind === "station" ? "station" : "poi")
      : text(p.kind_detail) || text(p.kind);
    candidates.push({ name, aliases, lon, lat, kind, source: "view", icon: layer === "pois" ? poiIcon(p.kind) : "flag",
      rank: typeof p.min_zoom === "number" ? p.min_zoom : 0 });
  }
  return candidates;
}
