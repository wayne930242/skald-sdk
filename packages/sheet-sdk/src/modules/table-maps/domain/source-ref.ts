/**
 * Names of map sources and their files (ADR 0023 §地圖來源契約): the grammar of a source id
 * (`<namespace>.<slug>`), of an asset name, of a `MapSourceRef`, and of a System's `maps`
 * declarations in `system.json` (`./maps/<id>/map.json`).
 */
import { MAP_SOURCE_ORIGINS, SHARED_MAP_OWNER, type MapSourceOrigin, type MapSourceRef } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";

/** One id segment: lower-case words joined by single hyphens. */
export const ID_SEGMENT = "[a-z0-9]+(?:-[a-z0-9]+)*";
const SOURCE_ID = new RegExp(`^${ID_SEGMENT}\\.${ID_SEGMENT}$`);
const SEGMENT = new RegExp(`^${ID_SEGMENT}$`);
/** A file name without a directory: lower-case words, at least one extension. */
const ASSET_NAME = /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)+$/;
const SYSTEM_MAP_PATH = new RegExp(`^\\./maps/(${ID_SEGMENT}\\.${ID_SEGMENT})/map\\.json$`);
/** A System slug or an extension slug, as `SYSTEM_ID_PATTERN` and the extension registry allow. */
const OWNER = /^[a-z0-9][a-z0-9-]{0,63}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const MAP_SOURCE_ID_MAX = 80;
export const MAP_ASSET_NAME_MAX = 120;
/** The file a System's source document lives in, inside `data/<slug>/maps/<id>/`. */
export const SYSTEM_MAP_SOURCE_FILE = "map.json";

export function isMapSourceId(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAP_SOURCE_ID_MAX && SOURCE_ID.test(value);
}

export function isIdSegment(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAP_SOURCE_ID_MAX && SEGMENT.test(value);
}

/** An asset name a source may reference: one file, no directory, no `..`. */
export function isMapAssetName(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAP_ASSET_NAME_MAX && ASSET_NAME.test(value) && !value.includes("..");
}

export function isMapSourceOrigin(value: unknown): value is MapSourceOrigin {
  return typeof value === "string" && (MAP_SOURCE_ORIGINS as readonly string[]).includes(value);
}

export function isMapSourceRef(value: unknown): value is MapSourceRef {
  if (typeof value !== "object" || value === null) return false;
  const { origin, owner, map } = value as Record<string, unknown>;
  if (!isMapSourceOrigin(origin) || !isMapSourceId(map) || typeof owner !== "string") return false;
  if (origin === "shared") return owner === SHARED_MAP_OWNER;
  return origin === "custom" ? UUID.test(owner) : OWNER.test(owner);
}

/**
 * The source ids `data/world-maps/catalogue.json` lists (`{ "maps": ["<namespace>.<slug>", …] }`):
 * the shared maps, each in `data/world-maps/<id>/map.json`. A malformed or repeated entry is
 * reported, never guessed; a missing `maps` lists none.
 */
export function sharedMapCatalogue(raw: unknown): SystemMapDeclarations {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ids: [], invalid: [-1] };
  const maps = (raw as Record<string, unknown>).maps;
  if (maps === undefined) return { ids: [], invalid: [] };
  if (!Array.isArray(maps)) return { ids: [], invalid: [-1] };
  const ids: string[] = [];
  const invalid: number[] = [];
  maps.forEach((entry, index) => {
    if (!isMapSourceId(entry) || ids.includes(entry)) invalid.push(index);
    else ids.push(entry);
  });
  return { ids, invalid };
}

/** One string per source, for maps and caches. */
export function mapSourceKey(ref: MapSourceRef): string {
  return `${ref.origin}:${ref.owner}:${ref.map}`;
}

/** Where a System declares source `id` in its `system.json`. */
export function systemMapPath(id: string): string {
  return `./maps/${id}/${SYSTEM_MAP_SOURCE_FILE}`;
}

export interface SystemMapDeclarations {
  readonly ids: readonly string[];
  /** Indexes of the `maps` entries that are not `./maps/<id>/map.json`, or repeat one. */
  readonly invalid: readonly number[];
}

/**
 * The source ids a System's `system.json` `maps` field declares. A missing field declares none;
 * a malformed entry is reported, never guessed.
 */
export function systemMapDeclarations(maps: unknown): SystemMapDeclarations {
  if (maps === undefined) return { ids: [], invalid: [] };
  if (!Array.isArray(maps)) return { ids: [], invalid: [-1] };
  const ids: string[] = [];
  const invalid: number[] = [];
  maps.forEach((entry, index) => {
    const id = typeof entry === "string" ? SYSTEM_MAP_PATH.exec(entry)?.[1] : undefined;
    if (!id || ids.includes(id) || id.length > MAP_SOURCE_ID_MAX) invalid.push(index);
    else ids.push(id);
  });
  return { ids, invalid };
}
