/**
 * Where a table's maps come from (ADR 0023 §地圖來源從哪裡來). A map source (`skald/map-source/v1`)
 * is data: a public built-in System declares it in `system.json`, an extension in its own
 * `maps` list, and a table's GM uploads a custom one. Table Maps reads every source through this
 * port and never imports a System, a plugin or an extension; the host merges what the
 * signed-in caller reads. A host without maps (the SDK previewer's default, a test) answers that
 * there are none.
 *
 * A source is named by its `MapSourceRef`: `owner` is the System slug (`system`), the extension
 * slug (`extension`), the table's custom asset id (`custom`) or `skald` for a map Skald serves to
 * every table whatever its System (`shared`, the real-world maps), and `map` is the source's own id
 * (`<namespace>.<slug>`).
 */

/** The one owner of a `shared` source: Skald itself. */
export const SHARED_MAP_OWNER = "skald";

export const MAP_SOURCE_ORIGINS = ["system", "extension", "custom", "shared"] as const;
export type MapSourceOrigin = (typeof MAP_SOURCE_ORIGINS)[number];

export interface MapSourceRef {
  readonly origin: MapSourceOrigin;
  readonly owner: string;
  readonly map: string;
}

/** A source the caller reads at a table. Its title and places come with `load`. */
export interface TableMapSourceSummary {
  readonly ref: MapSourceRef;
}

/**
 * What a host lends Table Maps for map sources. Every answer belongs to the signed-in caller and
 * may change on the next call (an extension grant is revoked at once). `list` returns null on
 * failure, so a caller can tell an outage from a table without maps; `load`, `loadEntries` and
 * `loadAsset` answer null for a source the caller does not read and on any failure. `load` and
 * `loadEntries` return the raw documents: the caller validates them (`validateMapSource`,
 * `validateMapEntries`).
 */
export interface TableMapSourcesPort {
  /** The sources the caller reads at `tableId`, a table of `systemSlug`; empty for none, null on failure. */
  list(tableId: string, systemSlug: string): Promise<readonly TableMapSourceSummary[] | null>;
  /** The source document (`skald/map-source/v1`). */
  load(ref: MapSourceRef): Promise<unknown>;
  /** The source's entries for `locale` (English when it has none in that locale). */
  loadEntries(ref: MapSourceRef, locale: string): Promise<unknown>;
  /** The derived skald/map-atlas/v1 document, under the same reader check as the source. */
  loadAtlas(ref: MapSourceRef, locale: string): Promise<unknown>;
  /** Same-origin URL for a named asset or tile of a loaded source; null if not URL-addressable. */
  assetUrl(ref: MapSourceRef, name: string): string | null;
  /** One asset the source names (its art, a raster variant). */
  loadAsset(ref: MapSourceRef, name: string): Promise<Blob | null>;
}

/** The port of a host that serves no maps: the SDK previewer, tests. */
export const NO_TABLE_MAP_SOURCES: TableMapSourcesPort = {
  list: async () => [],
  load: async () => null,
  loadEntries: async () => null,
  loadAtlas: async () => null,
  assetUrl: () => null,
  loadAsset: async () => null,
};
