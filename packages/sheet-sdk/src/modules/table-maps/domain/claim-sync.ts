/**
 * The map's side of the claim cell sync (ADR 0023 §地盤與據點格雙向同步): an organization sheet's
 * cells (through its System's adapter) next to the organization's claims on every map the caller
 * sees, read into the same four states the sheet shows, and the words of the preview every map
 * action that changes a sheet's marks opens first. Pure: no React, no backend.
 */
import {
  classifyClaimCells,
  type ClaimCellsState,
  type ClaimMarksPreview,
  type LocatedClaim,
  type OrganizationClaimCell,
  type OrganizationClaimsAdapter,
  type OrganizationClaimsSummary,
} from "@skald/sheet-sdk/modules/systems/domain/organization-claims";
import type { TableMapClaim, TableMapRow } from "./view";

/** One organization sheet as the map reads it. */
export interface MapOrganizationSheet {
  readonly id: string;
  readonly name: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * What the session lends the map of the table's organization sheets: their saved data (a hook,
 * reread when a sheet is saved) and one computed write, with the caller's own right to edit.
 */
export interface MapOrganizationSheets {
  useSheets(tableId: string, enabled: boolean): { readonly status: "loading" | "ready" | "error"; readonly sheets: readonly MapOrganizationSheet[] };
  write(organizationId: string, update: (data: Record<string, unknown>) => Record<string, unknown> | null): Promise<boolean>;
}

/** An organization's claim as the sync reads it: where, which cells, and the claim itself. */
export interface OrganizationMapClaim extends LocatedClaim {
  readonly claim: TableMapClaim;
}

/**
 * Whether a map's place is known to be gone from its source: `false` keeps the claim, as does a
 * map whose places the caller has not read. A custom map's places come with the view.
 */
export type PlaceGone = (map: TableMapRow, placeId: string) => boolean;

export const customPlaceGone: PlaceGone = (map, placeId) =>
  !map.locked && !!map.custom && !map.custom.places.some((place) => place.placeId === placeId);

/**
 * Every claim of `organizationId` on the open maps the caller sees, in map order. A claim on a
 * place its source no longer has is left out, so its cells read as held but not placed (ADR 0023).
 */
export function organizationClaims(maps: readonly TableMapRow[], organizationId: string, gone: PlaceGone = customPlaceGone): OrganizationMapClaim[] {
  return maps.flatMap((map) => map.locked ? [] : map.claims
    .filter((claim) => claim.holder.kind === "organization" && claim.holder.organizationId === organizationId)
    .filter((claim) => !gone(map, claim.placeId))
    .map((claim) => ({ claimId: claim.id, mapId: map.id, placeId: claim.placeId, crewCells: claim.crewCells, claim })));
}

export interface CrewOnMap {
  readonly sheet: MapOrganizationSheet;
  readonly cells: readonly OrganizationClaimCell[];
  readonly state: ClaimCellsState<OrganizationMapClaim>;
  readonly summary: OrganizationClaimsSummary;
}

/** The sheets whose System has claim cells, or whose organization holds turf, each with its four states. */
export function crewsOnMaps(
  adapter: OrganizationClaimsAdapter | null, sheets: readonly MapOrganizationSheet[], maps: readonly TableMapRow[], locale: string,
  gone: PlaceGone = customPlaceGone,
): CrewOnMap[] {
  return sheets.flatMap((sheet) => {
    const cells = adapter?.listCells(sheet.data, locale) ?? [];
    const claims = organizationClaims(maps, sheet.id, gone);
    if (cells.length === 0 && claims.length === 0) return [];
    const summary = adapter?.summarize(sheet.data) ?? { turf: 0, claims: 0, repNeeded: null };
    return [{ sheet, cells, state: classifyClaimCells(cells, claims), summary }];
  });
}

/** The names of `ids` among a sheet's cells, in sheet order; ids the sheet lacks keep their id. */
export function cellNames(cells: readonly OrganizationClaimCell[], ids: readonly string[]): string[] {
  const byId = new Map(cells.map((cell) => [cell.id, cell.label]));
  const known = cells.filter((cell) => ids.includes(cell.id)).map((cell) => cell.label);
  return [...known, ...ids.filter((id) => !byId.has(id))];
}

/** Whether a claim cell located here is no longer held on the sheet. */
export function isStaleCell(crew: CrewOnMap | undefined, cellId: string): boolean {
  return !!crew?.state.stale.some((entry) => entry.cell.id === cellId);
}

/**
 * Whether taking `cellIds` off `claim` removes the organization from the place: the server
 * deletes a presence row whose last cell leaves, colour and all.
 */
export function leavesPlace(claim: Pick<TableMapClaim, "role" | "crewCells">, cellIds: readonly string[]): boolean {
  return claim.role === "presence" && claim.crewCells.length > 0 && claim.crewCells.every((id) => cellIds.includes(id));
}

export interface SyncPreviewText {
  /** What happens to the sheet's marks. */
  readonly action: "mark" | "unmark" | "mixed";
  readonly marked: readonly string[];
  readonly unmarked: readonly string[];
  /** Turf held before → after, when it changes. */
  readonly turf: { readonly before: number; readonly after: number } | null;
  /** What advancing needs before → after, when it changes and the System has it. */
  readonly rep: { readonly before: number; readonly after: number } | null;
}

/** The facts the preview dialog words: which cells, turf and rep before and after. */
export function syncPreviewText(preview: ClaimMarksPreview): SyncPreviewText {
  const marked = preview.changes.filter((change) => change.held).map((change) => change.label);
  const unmarked = preview.changes.filter((change) => !change.held).map((change) => change.label);
  const { before, after } = preview;
  return {
    action: marked.length > 0 && unmarked.length > 0 ? "mixed" : marked.length > 0 ? "mark" : "unmark",
    marked,
    unmarked,
    turf: before.turf !== after.turf ? { before: before.turf, after: after.turf } : null,
    rep: before.repNeeded !== null && after.repNeeded !== null && before.repNeeded !== after.repNeeded
      ? { before: before.repNeeded, after: after.repNeeded } : null,
  };
}

/**
 * The marks a GM's change of a claim's cells asks of the sheet: cells added that the sheet does
 * not hold get marked, cells taken off that it holds get unmarked.
 */
export function cellChangeMarks(
  cells: readonly OrganizationClaimCell[], before: readonly string[], after: readonly string[],
): { cellId: string; held: boolean }[] {
  const held = new Set(cells.filter((cell) => cell.held && !cell.alwaysHeld).map((cell) => cell.id));
  const fixed = new Set(cells.filter((cell) => cell.alwaysHeld).map((cell) => cell.id));
  const added = after.filter((id) => !before.includes(id) && !held.has(id) && !fixed.has(id)).map((cellId) => ({ cellId, held: true }));
  const removed = before.filter((id) => !after.includes(id) && held.has(id)).map((cellId) => ({ cellId, held: false }));
  return [...added, ...removed];
}
