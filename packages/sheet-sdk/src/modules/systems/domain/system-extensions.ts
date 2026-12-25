/**
 * Private extensions of a public System (ADR 0021): text, data and assets a public plugin may show
 * only to the accounts that read the extension. The plugin never knows the private content; it
 * knows the extension-point ids in its own public data, asks its host which extensions the caller
 * reads, and loads the parts it needs, keyed by those ids. A host without extensions (the SDK
 * previewer, a test) answers that there are none, and the plugin shows its public fallbacks.
 */

/** The data parts an extension can provide; `rules` and `names` are per locale. */
export const SYSTEM_EXTENSION_PARTS = ["rules", "names", "gameData"] as const;
export type SystemExtensionPart = (typeof SYSTEM_EXTENSION_PARTS)[number];

export function isSystemExtensionPart(value: string): value is SystemExtensionPart {
  return (SYSTEM_EXTENSION_PARTS as readonly string[]).includes(value);
}

/**
 * A map source an extension declares (ADR 0023): the source's id and the asset that holds the
 * source document. The art and entries the source names are assets of the same extension.
 */
export interface SystemExtensionMap {
  readonly id: string;
  readonly source: string;
}

/**
 * A mystery pack an extension declares (ADR 0026 §私有擴充裡的案件): the asset that holds its
 * `skald/mystery-pack/v1` document in `locale`. An extension declares at most one per locale.
 */
export interface SystemExtensionMysteryPack {
  readonly locale: string;
  readonly source: string;
}

/** An extension the caller reads, and what it provides. */
export interface SystemExtensionSummary {
  readonly slug: string;
  readonly parts: readonly SystemExtensionPart[];
  /** Names of the binary or large assets it serves (a map SVG, …). */
  readonly assets: readonly string[];
  /** The map sources it declares; absent or empty for none. */
  readonly maps?: readonly SystemExtensionMap[];
  /** Its mystery packs, one per locale; absent or empty for none. */
  readonly mysteries?: readonly SystemExtensionMysteryPack[];
  /**
   * The asset that lists its scenarios (`skald/extension-scenarios/v1`) a table's GM may mount;
   * absent for none.
   */
  readonly scenarioIndex?: string;
}

/**
 * What a host lends a System plugin for its extensions. Every answer belongs to the signed-in
 * caller and may change on the next call (a grant is revoked at once), so callers never cache it
 * across sessions. `load` and `loadAsset` read a failure as "not available"; `list` returns null on
 * failure, so a caller can tell an outage from a system with no extensions.
 */
export interface SystemExtensionsPort {
  /** The extensions of `systemSlug` the caller reads; empty for none, null on failure. */
  list(systemSlug: string): Promise<readonly SystemExtensionSummary[] | null>;
  /** One part of an extension, for `locale`; null when the caller does not read it, or on failure. */
  load(systemSlug: string, extensionSlug: string, part: SystemExtensionPart, locale: string): Promise<unknown>;
  /** One asset of an extension; null when the caller does not read it, or on failure. */
  loadAsset(systemSlug: string, extensionSlug: string, name: string): Promise<Blob | null>;
}

/** The port of a host that serves no extensions: the SDK previewer, tests. */
export const NO_SYSTEM_EXTENSIONS: SystemExtensionsPort = {
  list: async () => [],
  load: async () => null,
  loadAsset: async () => null,
};
