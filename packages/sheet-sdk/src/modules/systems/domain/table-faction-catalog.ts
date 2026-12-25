/**
 * The factions a table's map may name as turf holders (ADR 0023 §與組織卡、派系追蹤的整合, ADR 0024):
 * the map source's own `holders` catalogue, minus the factions the table's GM hid, plus the
 * table's custom factions. A System with a faction tracker provides it; a System without
 * one leaves it unregistered and the map uses its source's catalogue alone. Contract only: the
 * faction tracker implements it.
 */

export type TableFactionCatalogError = "forbidden" | "not_found" | "conflict" | "invalid" | "unavailable";
export type TableFactionCatalogResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: TableFactionCatalogError };

export interface TableFactionCatalogEntry {
  /** A source catalogue id, or a custom faction's `custom-<8 hex>`. */
  readonly id: string;
  readonly name: Readonly<Record<string, string>>;
  /** A category id of the source catalogue; null for custom factions and loose entries. */
  readonly category: string | null;
  readonly custom: boolean;
  /** The GM hid it from players: set only in the GM's list (a player's list leaves it out). */
  readonly hidden?: boolean;
}

export interface TableFactionCatalogPort {
  /** The factions the caller may see at `tableId`: a player's list leaves hidden ones out, the GM's flags them. */
  list(tableId: string): Promise<TableFactionCatalogResult<readonly TableFactionCatalogEntry[]>>;
  /**
   * Turns a free-text turf holder into a custom faction (the GM's): every map claim naming that
   * text names the new faction instead, in the same transaction.
   */
  createFromText(tableId: string, text: string): Promise<TableFactionCatalogResult<{ readonly factionId: string }>>;
  /** Calls `listener` when the catalogue may have changed; returns the unsubscribe. */
  subscribe(tableId: string, listener: () => void): () => void;
}
