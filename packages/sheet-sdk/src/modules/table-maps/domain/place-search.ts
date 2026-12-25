import { containsAnchor } from "./label-layout";
import type { BoardPoint, Rect } from "./map-camera";
import type { MapPlace } from "./map-source";
import { inArea, type PlayArea } from "./play-area";
import { haversineKm, projectMercator, type LonLat } from "./projection";
import type { MapProjection } from "./source-model";
import { boardToLonLat, lonLatToBoard } from "./vector-view";
import type { MarkerIcon } from "./view";

/** An index entry or a loaded tile. Aliases are for matching only, never for display. */
export interface SearchCandidate {
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly kind: string;
  readonly rank: number;
  readonly lon: number;
  readonly lat: number;
  readonly source: "index" | "view" | "nearby";
  readonly icon?: MarkerIcon;
}

export interface SearchView {
  readonly bounds: Rect;
  readonly visible: Rect;
  readonly projection: MapProjection;
  readonly areas: readonly PlayArea[];
  readonly places?: Iterable<Pick<MapPlace, "name" | "anchor">>;
}

export interface SearchHit extends SearchCandidate {
  readonly at: BoardPoint;
  readonly distanceKm: number;
}

export type SearchKey = (text: string) => string;
export function searchKey(text: string): string {
  return text.normalize("NFKD").toLowerCase().replace(/[\s\u0300-\u036f]/gu, "").normalize("NFC").replaceAll("\u81fa", "\u53f0");
}

/**
 * Fold both sides character by character so phrase exceptions never break prefixes.
 * The dictionary is the caller's (ui/han-search-key), so the domain stays dependency-free.
 * Never send a search key to a label or marker.
 */
export function hanSearchKey(fold: (ch: string) => string): SearchKey {
  return (text: string) => searchKey(text).replace(/\p{Script=Han}/gu, ch => fold(ch));
}

export function placeMatches(name: string, query: string, normalize = searchKey) {
  return normalize(name).includes(normalize(query));
}

export function searchZoom(kind: string) {
  switch (kind) {
    case "city": case "island": return 11;
    case "town": case "islet": return 12;
    case "village": case "suburb": case "hamlet": return 14;
    default: return 15;
  }
}

/** A source place keeps its entry and links. Among OSM duplicates keep the best navigable hit. */
export function searchPlaces(query: string, candidates: readonly SearchCandidate[], view: SearchView, normalize = searchKey) {
  const { projection, bounds, visible, areas } = view;
  const needle = normalize(query);
  const centre = boardToLonLat(projection, bounds, { x: visible.x + visible.width / 2, y: visible.y + visible.height / 2 });
  const ranked = [];
  for (const item of candidates) {
    const key = normalize(item.name);
    if (!key.includes(needle) && !item.aliases?.some(alias => normalize(alias).includes(needle))) continue;
    const ll: LonLat = [item.lon, item.lat];
    const at = lonLatToBoard(projection, bounds, ll);
    const inView = containsAnchor(visible, at);
    if (item.source === "view" && !inView) continue;
    const [u, v] = projectMercator(projection, ll);
    const inside = !areas.length || areas.some(area => inArea(area, { u, v }));
    const distanceKm = haversineKm(centre, ll, projection.radiusKm);
    ranked.push({ key, ll, inside, inView, hit: { ...item, at, distanceKm } });
  }
  // A background match never wins a duplicate over the foreground. Among nearby namesakes
  // keep the closest one, not the largest town or the first shard we happened to download.
  ranked.sort((a, b) => Number(b.inside) - Number(a.inside) || Number(b.inView) - Number(a.inView)
    || Number(a.hit.source === "nearby") - Number(b.hit.source === "nearby")
    || (a.hit.source === "nearby" ? a.hit.distanceKm - b.hit.distanceKm : 0)
    || searchZoom(a.hit.kind) - searchZoom(b.hit.kind) || a.hit.rank - b.hit.rank || a.hit.distanceKm - b.hit.distanceKm);

  const seen = new Map<string, LonLat[]>();
  function duplicate(key: string, at: LonLat) {
    const points = seen.get(key) ?? [];
    if (points.some(other => haversineKm(at, other, projection.radiusKm) <= 2)) return true;
    points.push(at);
    seen.set(key, points);
    return false;
  }
  for (const place of view.places ?? []) {
    const key = normalize(place.name);
    if (key.includes(needle)) duplicate(key, boardToLonLat(projection, bounds, place.anchor));
  }
  const hits: SearchHit[] = [];
  let outside = 0;
  for (const item of ranked) {
    if (duplicate(item.key, item.ll)) continue;
    if (item.inside) hits.push(item.hit);
    else outside++;
  }
  return { hits, outside };
}
