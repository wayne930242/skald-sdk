/**
 * A table's maps as sheet code reaches them (ADR 0023 §與組織卡、派系追蹤的整合): a System's crew
 * or character sheet at a table lists the turf a holder has on the table's maps, jumps to a place,
 * and places or lifts one of its organization's claim cells, through this port only. The app backs
 * it with the table maps (`modules/table-maps/ui/system-port.ts`); inside a table
 * session `locate` opens the 地圖 tab. The SDK previewer keeps claims in memory and opens nothing.
 *
 * Every answer is the caller's projection: a player never learns of a GM-only map or claim, and
 * placing a cell answers the same whether the place has hidden holders or not.
 */
import type { MapSourceRef } from "./table-map-sources";

export type TableMapsPortError = "forbidden" | "not_found" | "conflict" | "invalid" | "unavailable";
export type TableMapsPortResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: TableMapsPortError };

/** One claim (turf) the caller sees on one of the table's maps. */
export interface TableMapClaimRef {
  readonly claimId: string;
  readonly mapId: string;
  readonly placeId: string;
  /** The place's name in the caller's locale; null when the caller does not read its source. */
  readonly placeName: string | null;
  readonly role: "control" | "presence";
  /** The organization's claim cells located here; empty for any other holder. */
  readonly crewCells: readonly string[];
  /** A claim only the table's GM sees (never true for anyone else). */
  readonly gmOnly: boolean;
}

export type TableMapClaimFilter = { readonly organizationId: string } | { readonly factionId: string };

/** What a sheet asks the map to show. */
export type TableMapTarget =
  | { readonly kind: "place"; readonly mapId: string; readonly placeId: string }
  /** A faction's places: its links in the map's source, then its turf. */
  | { readonly kind: "faction"; readonly id: string }
  /** A person's haunts: the map source's `npc:<id>` links. */
  | { readonly kind: "npc"; readonly id: string }
  /** An organization's turf; with `cellId`, that claim cell (where it is, or the map ready to place it). */
  | { readonly kind: "organization"; readonly id: string; readonly cellId?: string };

/** A place the caller can be shown. `mapId` is null for a source the table has no map row for yet. */
export interface TableMapPlaceRef {
  readonly mapId: string | null;
  readonly source: MapSourceRef | null;
  readonly placeId: string;
  readonly name: string | null;
}

export interface TableMapsPort {
  /**
   * The caller's claims of one holder on the maps they see at `tableId`, a table of `systemSlug`
   * (place names come from the sources the caller reads), and whether they may place cells.
   */
  listClaims(
    tableId: string, systemSlug: string, filter: TableMapClaimFilter, locale: string,
  ): Promise<TableMapsPortResult<{
    readonly claims: readonly TableMapClaimRef[];
    /** A map the caller may place cells on exists (any for the GM, a public one for a player). */
    readonly canPlace: boolean;
  }>>;
  /**
   * Every faction's claims the caller sees at `tableId`, a table of `systemSlug`, from one read of
   * the maps, keyed by faction id (a faction without turf is absent). `hasClaims` covers every
   * holder in that same projection, including organizations and free text; absent on older hosts.
   */
  listFactionClaims(
    tableId: string, systemSlug: string, locale: string,
  ): Promise<TableMapsPortResult<ReadonlyMap<string, readonly TableMapClaimRef[]>> & { readonly hasClaims?: boolean }>;
  /**
   * The places `target` leads to at `tableId`, a table of `systemSlug`: its links in the sources
   * the caller reads (a source the table has no map row for yet included), then its turf; empty
   * when it leads nowhere.
   */
  findPlaces(
    tableId: string, systemSlug: string, target: TableMapTarget, locale: string,
  ): Promise<TableMapsPortResult<readonly TableMapPlaceRef[]>>;
  /** Whether this host can open the table's map (`locate`); false outside a table session. */
  canLocate(): boolean;
  /** Opens the table's map on `target`; false when this host cannot. */
  locate(tableId: string, target: TableMapTarget): boolean;
  /** A place's name in the caller's locale, or null when they do not read its source (at `tableId`, a table of `systemSlug`). */
  placeName(tableId: string, systemSlug: string, ref: MapSourceRef, placeId: string, locale: string): Promise<string | null>;
  /**
   * Places one of an organization's claim cells at a place of a public map (`claim.locate_cell`):
   * whoever edits the organization sheet, and the GM. The cell leaves wherever it was.
   */
  locateCell(
    tableId: string, cell: { readonly organizationId: string; readonly cellId: string; readonly mapId: string; readonly placeId: string },
  ): Promise<TableMapsPortResult<{ readonly claimId: string }>>;
  /** Takes a claim cell off the map (`claim.unlocate_cell`); a cell not on the map is left alone. */
  unlocateCell(
    tableId: string, cell: { readonly organizationId: string; readonly cellId: string },
  ): Promise<TableMapsPortResult<null>>;
  /** Calls `listener` when what the caller sees on the table's maps may have changed; returns the unsubscribe. */
  subscribe(tableId: string, listener: () => void): () => void;
}

/**
 * Table maps kept in memory, for a host without a backend (the SDK previewer, tests): the caller
 * is the GM, there are no sources (so no place names or links), and nothing opens a map.
 */
export function memoryTableMaps(): TableMapsPort & {
  /** Adds a claim as the GM would (tests and previewer fixtures). */
  seed(tableId: string, claim: { readonly mapId: string; readonly placeId: string; readonly organizationId?: string; readonly factionId?: string; readonly crewCells?: readonly string[] }): string;
} {
  interface Row { id: string; mapId: string; placeId: string; organizationId: string | null; factionId: string | null; crewCells: string[] }
  const tables = new Map<string, Row[]>();
  const listeners = new Map<string, Set<() => void>>();
  const of = (tableId: string) => {
    let rows = tables.get(tableId);
    if (!rows) tables.set(tableId, (rows = []));
    return rows;
  };
  const notify = (tableId: string) => { for (const listener of listeners.get(tableId) ?? []) listener(); };
  let next = 0;
  const newId = () => `claim-${(next += 1)}`;
  const removeCell = (rows: Row[], organizationId: string, cellId: string) => {
    const row = rows.find((entry) => entry.organizationId === organizationId && entry.crewCells.includes(cellId));
    if (!row) return;
    row.crewCells = row.crewCells.filter((id) => id !== cellId);
    if (row.crewCells.length === 0) rows.splice(rows.indexOf(row), 1);
  };
  return {
    seed(tableId, claim) {
      const id = newId();
      of(tableId).push({
        id, mapId: claim.mapId, placeId: claim.placeId, organizationId: claim.organizationId ?? null,
        factionId: claim.factionId ?? null, crewCells: [...(claim.crewCells ?? [])],
      });
      notify(tableId);
      return id;
    },
    async listClaims(tableId, _systemSlug, filter) {
      const rows = of(tableId).filter((row) => ("organizationId" in filter ? row.organizationId === filter.organizationId : row.factionId === filter.factionId));
      return {
        ok: true,
        value: {
          canPlace: true,
          claims: rows.map((row) => ({
            claimId: row.id, mapId: row.mapId, placeId: row.placeId, placeName: null, role: "presence", crewCells: [...row.crewCells], gmOnly: false,
          })),
        },
      };
    },
    async listFactionClaims(tableId) {
      const byFaction = new Map<string, TableMapClaimRef[]>();
      for (const row of of(tableId)) {
        if (row.factionId === null) continue;
        const ref: TableMapClaimRef = { claimId: row.id, mapId: row.mapId, placeId: row.placeId, placeName: null, role: "presence", crewCells: [...row.crewCells], gmOnly: false };
        byFaction.set(row.factionId, [...(byFaction.get(row.factionId) ?? []), ref]);
      }
      return { ok: true, value: byFaction, hasClaims: of(tableId).length > 0 };
    },
    async findPlaces(tableId, _systemSlug, target) {
      if (target.kind === "place") return { ok: true, value: [{ mapId: target.mapId, source: null, placeId: target.placeId, name: null }] };
      if (target.kind === "npc") return { ok: true, value: [] };
      const rows = of(tableId).filter((row) => target.kind === "faction" ? row.factionId === target.id
        : row.organizationId === target.id && (!target.cellId || row.crewCells.includes(target.cellId)));
      return { ok: true, value: rows.map((row) => ({ mapId: row.mapId, source: null, placeId: row.placeId, name: null })) };
    },
    canLocate: () => false,
    locate: () => false,
    placeName: async () => null,
    async locateCell(tableId, cell) {
      const rows = of(tableId);
      removeCell(rows, cell.organizationId, cell.cellId);
      let row = rows.find((entry) => entry.organizationId === cell.organizationId && entry.mapId === cell.mapId && entry.placeId === cell.placeId);
      if (!row) {
        row = { id: newId(), mapId: cell.mapId, placeId: cell.placeId, organizationId: cell.organizationId, factionId: null, crewCells: [] };
        rows.push(row);
      }
      row.crewCells.push(cell.cellId);
      notify(tableId);
      return { ok: true, value: { claimId: row.id } };
    },
    async unlocateCell(tableId, cell) {
      removeCell(of(tableId), cell.organizationId, cell.cellId);
      notify(tableId);
      return { ok: true, value: null };
    },
    subscribe(tableId, listener) {
      let set = listeners.get(tableId);
      if (!set) listeners.set(tableId, (set = new Set()));
      set.add(listener);
      return () => { set.delete(listener); };
    },
  };
}
