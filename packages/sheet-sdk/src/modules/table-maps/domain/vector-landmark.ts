import { containsAnchor } from "./label-layout";
import { distance, type BoardPoint, type Rect } from "./map-camera";
import type { LonLat } from "./projection";
import { vectorLayerGroup, type VectorLayerGroup } from "./vector-layers";
import { MAP_LIMITS, type MarkerIcon } from "./view";

interface LandmarkPrefill {
  readonly group: Exclude<VectorLayerGroup, "water">;
  /** Protomaps building footprints often carry no name. The card supplies a localized one. */
  readonly label: string | null;
  readonly icon: MarkerIcon;
}

export interface VectorLandmark extends LandmarkPrefill {
  readonly at: BoardPoint;
}

export type VectorLanguage = "zh-Hant" | "en";

// Only point and line hits need coordinates. Other rendered shapes use the tap itself.
type Position = readonly number[];
type Geometry =
  | { readonly type: "Point"; readonly coordinates: Position }
  | { readonly type: "LineString"; readonly coordinates: readonly Position[] }
  | { readonly type: "MultiLineString"; readonly coordinates: readonly (readonly Position[])[] }
  | { readonly type: "Polygon" | "MultiPolygon" | "MultiPoint" | "GeometryCollection" };

interface RenderedFeature {
  readonly layer: { readonly id: string; readonly type: string };
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: Geometry;
}

export function poiIcon(kind: unknown): MarkerIcon {
  switch (kind) {
    case "attraction": case "museum": case "monument": case "park": return "star";
    case "hotel": case "hostel": case "guest_house": return "home";
    case "mall": case "marketplace": case "supermarket": case "retail": case "shop": return "coins";
    case "viewpoint": case "observation_tower": return "eye";
    case "station": case "bus_stop": case "airport": return "flag";
    default: return "pin";
  }
}

const name = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function landmarkPrefill(layer: string, properties: RenderedFeature["properties"], language: VectorLanguage): LandmarkPrefill | null {
  const group = vectorLayerGroup(layer);
  if (!group || group === "water" || layer.startsWith("boundaries")) return null;
  const text = name(properties[`name:${language}`]) || name(properties.name);
  if (!text && layer !== "buildings") return null;
  const label = text ? [...text].slice(0, MAP_LIMITS.label).join("") : null;
  const icon = group === "pois" ? poiIcon(properties.kind) : group === "buildings" ? "home" : "flag";
  return { group, label, icon };
}

function lineDistance(line: readonly Position[], tap: BoardPoint, project: (point: Position) => BoardPoint): number {
  let best = Infinity;
  let previous: BoardPoint | undefined;
  for (const position of line) {
    const end = project(position);
    if (previous) {
      const dx = end.x - previous.x, dy = end.y - previous.y;
      const length2 = dx * dx + dy * dy;
      const t = length2 ? Math.max(0, Math.min(1, ((tap.x - previous.x) * dx + (tap.y - previous.y) * dy) / length2)) : 0;
      best = Math.min(best, distance(tap, { x: previous.x + t * dx, y: previous.y + t * dy }));
    }
    previous = end;
  }
  return best;
}

/** A rendered label beats the shape behind it. Ties keep draw order, topmost first. */
export function nearestLandmark(features: readonly RenderedFeature[], tap: BoardPoint, shown: ReadonlySet<string>,
  toBoard: (point: LonLat) => BoardPoint, bounds: Rect, language: VectorLanguage): VectorLandmark | null {
  const project = ([lon, lat]: Position) => toBoard([lon, lat]);
  if (!containsAnchor(bounds, tap)) return null;
  let best: VectorLandmark | null = null, rank = Infinity, nearest = Infinity;
  for (const feature of features) {
    const fields = landmarkPrefill(feature.layer.id, feature.properties, language);
    if (!fields || !shown.has(fields.group)) continue;
    const priority = !fields.label ? 3 : feature.layer.type === "symbol" ? 0 : fields.group === "streets" ? 1 : 2;
    if (priority > rank) continue;
    const geometry = feature.geometry;
    // A label can be offset from its point. Lines and footprints have no single anchor: use the tap.
    const at = geometry.type === "Point" ? project(geometry.coordinates) : tap;
    if (!containsAnchor(bounds, at)) continue;
    const d = geometry.type === "LineString" ? lineDistance(geometry.coordinates, tap, project)
      : geometry.type === "MultiLineString" ? Math.min(...geometry.coordinates.map((line) => lineDistance(line, tap, project)))
      : distance(at, tap);
    if (priority === rank && d >= nearest) continue;
    best = { ...fields, at };
    rank = priority;
    nearest = d;
  }
  return best;
}
