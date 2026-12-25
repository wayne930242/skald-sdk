import { z } from "zod";
import type { MapProjection } from "./source-model";

export const PLACE_INDEX_ROOT = "https://maps.skald.tw/search/";
export const FIRST_SHARD_ZOOM = 6;
export const LAST_SHARD_ZOOM = 22;
export const PLACE_KINDS = [
  "city", "town", "village", "suburb", "quarter", "neighbourhood", "hamlet", "locality", "island", "islet",
] as const;

const name = z.string().min(1);
export const placeIndexEntry = z.strictObject({
  id: z.string().regex(/^n[1-9]\d*$/),
  kind: z.enum([...PLACE_KINDS, "wikidata"]),
  /** Higher ranks come first. */
  rank: z.int().nonnegative(),
  lon: z.number().min(-180).max(180), lat: z.number().min(-90).max(90),
  name, zhHant: name.optional(), zhTW: name.optional(), en: name.optional(), ja: name.optional(),
  /** OpenCC-folded name:zh. An alias for matching, never a label. */
  zh: name.optional(),
});
export type PlaceIndexEntry = z.infer<typeof placeIndexEntry>;
export type PlaceBounds = Pick<MapProjection, "west" | "south" | "east" | "north">;
export interface PlaceIndexResult {
  readonly entries: readonly PlaceIndexEntry[];
  /** A normal read omitted distant tiles, or a cache-only scan reached its work or result limit. */
  readonly truncated: boolean;
}
export interface PlaceIndexRequest {
  bbox: PlaceBounds; query: string; signal?: AbortSignal; normalize?: (text: string) => string;
}
export interface ReadPlaceIndex {
  (request: PlaceIndexRequest): Promise<PlaceIndexResult>;
  /** Typed matches from the current in-memory index only. Missing tiles do not count as truncation. */
  readonly cached?: (request: PlaceIndexRequest) => Promise<PlaceIndexResult>;
}

export function displayPlaceName(entry: PlaceIndexEntry, locale: string): string {
  return (locale === "zh-TW" ? entry.zhHant : entry.en) ?? entry.name;
}

export function normalizePlaceName(text: string): string {
  return text.normalize("NFKC").trim().toLowerCase().replaceAll("\u53f0", "\u81fa");
}

export function placeAliases(p: PlaceIndexEntry) {
  return [p.name, p.zhHant, p.zhTW, p.en, p.ja, p.zh].filter((name): name is string => !!name);
}

const worldX = (lon: number) => (lon + 180) / 360;
const worldY = (lat: number) => Math.max(0, Math.min(1, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2));

function tile(lon: number, lat: number, z: number) {
  const side = 2 ** z;
  const index = (v: number) => Math.max(0, Math.min(side - 1, Math.floor(v * side)));
  return { x: index(worldX(lon)), y: index(worldY(lat)) };
}

export function placeShardKey(lon: number, lat: number, z: number): string {
  const { x, y } = tile(lon, lat, z);
  return `${z}/${x}/${y}`;
}

/** Compare distance to tile edges in one Mercator world, even across zooms and the date line. */
export function nearestPlaceShards(leaves: PlaceIndexPointer["leaves"], bbox: PlaceBounds, limit: number) {
  const wrapped = bbox.west > bbox.east;
  const cx = ((worldX(bbox.west) + worldX(bbox.east) + Number(wrapped)) / 2) % 1;
  const cy = (worldY(bbox.north) + worldY(bbox.south)) / 2;
  const candidates = [];
  for (const leaf of leaves) {
    const [z, x, y] = leaf.key.split("/").map(Number);
    const nw = tile(bbox.west, bbox.north, z), se = tile(bbox.east, bbox.south, z);
    if (y < nw.y || y > se.y || (wrapped ? x < nw.x && x > se.x : x < nw.x || x > se.x)) continue;
    const side = 2 ** z;
    const dx = Math.abs((x + 0.5) / side - cx);
    const dy = Math.abs((y + 0.5) / side - cy);
    const distance = Math.max(0, Math.min(dx, 1 - dx) - 0.5 / side) ** 2 + Math.max(0, dy - 0.5 / side) ** 2;
    candidates.push({ leaf, distance });
  }
  candidates.sort((a, b) => a.distance - b.distance);
  return { shards: candidates.slice(0, limit).map(c => c.leaf), truncated: candidates.length > limit };
}

const buildId = z.string().regex(/^\d{8}-\d+-\d+$/);
const shardKey = z.string().regex(/^\d+\/(0|[1-9]\d*)\/(0|[1-9]\d*)$/).refine(key => {
  const [z, x, y] = key.split("/").map(Number);
  return z >= FIRST_SHARD_ZOOM && z <= LAST_SHARD_ZOOM && x < 2 ** z && y < 2 ** z && key === `${z}/${x}/${y}`;
});
const pointer = z.strictObject({
  schema: z.literal(1), build: buildId, url: z.string(),
  major: z.int().nonnegative(), total: z.int().nonnegative(),
  leaves: z.array(z.strictObject({ key: shardKey, count: z.int().positive() })),
  retired: z.array(z.strictObject({ build: buildId, superseded_at: z.iso.datetime() })),
});
export type PlaceIndexPointer = z.infer<typeof pointer>;

export function parsePlaceIndexPointer(raw: unknown): PlaceIndexPointer | null {
  const result = pointer.safeParse(raw);
  if (!result.success) return null;
  const p = result.data;
  if (p.url !== `${PLACE_INDEX_ROOT}${p.build}/` || p.retired.some(r => r.build === p.build)) return null;
  if (p.leaves.reduce((n, leaf) => n + leaf.count, p.major) !== p.total) return null;
  const keys = new Set(p.leaves.map(leaf => leaf.key));
  if (keys.size !== p.leaves.length) return null;
  // A tile cannot be both a leaf and a parent of another leaf.
  for (const key of keys) {
    let [z, x, y] = key.split("/").map(Number);
    while (z > FIRST_SHARD_ZOOM) {
      z--;
      x = Math.floor(x / 2);
      y = Math.floor(y / 2);
      if (keys.has(`${z}/${x}/${y}`)) return null;
    }
  }
  return p;
}
