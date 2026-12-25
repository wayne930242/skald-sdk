/**
 * Creature cards as sheet code and the table reach them: a System whose plugin has a compact GM
 * creature card offers a blank card and its ready-made catalogs (a bestiary) when the GM creates
 * an NPC, and the card reads a catalog creature's stats and text through this port in the reader's
 * locale. The new NPC is an ordinary table character, so who may see or edit it is unchanged.
 * Which catalogs a System's tables offer is the app's registry, not the System's.
 */

/** A ready-made creature as the bestiary lists it. */
export interface TableCreatureEntry {
  readonly id: string;
  readonly name: string;
  /** Another name search matches (the English name in a zh view); omitted when equal to `name`. */
  readonly altName?: string;
  /** A short line for the GM (Skald's own summary; D&D: the CR, size and type). */
  readonly summary: string;
  /** The entry's values per facet id of its catalog. */
  readonly facets?: Readonly<Record<string, readonly string[]>>;
}

/** A filter the bestiary offers over a catalog's entries. */
export interface TableCreatureFacet {
  readonly id: string;
  readonly label: string;
  /** `max`: values ordered low to high, keep entries at or below the choice (D&D CR). `oneOf`: the entry carries the value. */
  readonly kind: "max" | "oneOf";
  readonly values: readonly { readonly value: string; readonly label: string }[];
}

export interface TableCreatureCatalogOption {
  readonly catalogId: string;
  readonly label: string;
  /** Credit the bestiary prints under the list (SRD 5.2.1 CC-BY-4.0). */
  readonly attribution?: string;
  readonly facets?: readonly TableCreatureFacet[];
  readonly entries: readonly TableCreatureEntry[];
}

/** What 建立 NPC offers on a System's tables besides an ordinary character sheet. */
export interface TableCreatureOptions {
  /** The data patch that makes a new table character a blank creature card; absent when the System offers catalogs only. */
  readonly blank?: Record<string, unknown>;
  readonly catalogs: readonly TableCreatureCatalogOption[];
  /** The data patch that makes a new table character a catalog creature, kept as a reference. */
  fromCatalog(catalogId: string, entryId: string): Record<string, unknown>;
}

export interface TableCreaturesPort {
  /** Metadata only: listing the party must not load catalogs. */
  readonly blankSystems?: readonly string[];
  isCreature?(systemSlug: string, data: Record<string, unknown>): Promise<boolean>;
  /** The creature cards a System's tables offer, or null when its plugin has none. */
  options(systemSlug: string, locale: string): Promise<TableCreatureOptions | null>;
  /**
   * A catalog in `locale` as its provider hands it over, for the System's card to validate; null
   * for a catalog this host does not know.
   */
  catalog(catalogId: string, locale: string): Promise<unknown>;
}
