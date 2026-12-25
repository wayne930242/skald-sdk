/**
 * An organization sheet's claim cells as a table map syncs them (ADR 0023 §地盤與據點格雙向同步).
 * Which cells a sheet has, which of them count as turf and what rep they save are a System's rules,
 * not data, so each System that wants its sheet's cells on the map writes one small adapter; the
 * map and the sheet never parse the sheet's data themselves. Held is the sheet's fact; where a
 * cell sits is the map's (`crew_cells` of the organization's claims). Both sides read the four
 * states below from `classifyClaimCells`, and neither repairs a mismatch on its own.
 */

export type ClaimCellKind = "turf" | "claim" | "lair";

export interface OrganizationClaimCell {
  readonly id: string;
  readonly kind: ClaimCellKind;
  /** The cell's name in the caller's locale. */
  readonly label: string;
  readonly held: boolean;
  /** Held whatever the sheet says (a gang's own lair): `mark` never changes it. */
  readonly alwaysHeld: boolean;
}

export interface OrganizationClaimsSummary {
  readonly turf: number;
  readonly claims: number;
  /** What the organization needs to advance (such as rep to the next tier); null for a System without it. */
  readonly repNeeded: number | null;
}

export interface OrganizationClaimsAdapter {
  /** The sheet's cells in sheet order; empty when the sheet has no claim table (no crew type). */
  listCells(data: Readonly<Record<string, unknown>>, locale: string): readonly OrganizationClaimCell[];
  /**
   * The top-level keys to write so `cellId` is `held`; null when the sheet has no such cell, when
   * it is always held, or when it already is.
   */
  mark(data: Readonly<Record<string, unknown>>, cellId: string, held: boolean): Record<string, unknown> | null;
  summarize(data: Readonly<Record<string, unknown>>): OrganizationClaimsSummary;
}

/** One of the organization's claims on a table map, as far as the cells go. */
export interface LocatedClaim {
  readonly claimId: string;
  readonly mapId: string;
  readonly placeId: string;
  readonly crewCells: readonly string[];
}

export interface ClaimCellsState<C extends LocatedClaim = LocatedClaim> {
  /** Held on the sheet and placed on the map. */
  readonly located: readonly { readonly cell: OrganizationClaimCell; readonly claim: C }[];
  /** Held on the sheet, not on any map. */
  readonly unlocated: readonly OrganizationClaimCell[];
  /** Placed on the map but no longer held on the sheet (the other side unmarked it, or a sync broke halfway). */
  readonly stale: readonly { readonly cell: OrganizationClaimCell; readonly claim: C }[];
  /**
   * The organization's turf on the map that no cell of its sheet maps to: marked by the GM,
   * or naming cells of another crew type's table. A claim that also names a known cell is listed
   * here too, so a cell id the sheet lost (a crew type change) still shows. It counts for no rep.
   */
  readonly mapOnly: readonly C[];
}

export type ClaimCellStateName = "located" | "unlocated" | "stale" | "open";

/** The four states, the same on the sheet and on the map. */
export function classifyClaimCells<C extends LocatedClaim>(
  cells: readonly OrganizationClaimCell[], claims: readonly C[],
): ClaimCellsState<C> {
  const known = new Map(cells.map((cell) => [cell.id, cell]));
  const at = new Map<string, C>();
  for (const claim of claims) {
    for (const cellId of claim.crewCells) if (known.has(cellId) && !at.has(cellId)) at.set(cellId, claim);
  }
  const located: { cell: OrganizationClaimCell; claim: C }[] = [];
  const stale: { cell: OrganizationClaimCell; claim: C }[] = [];
  const unlocated: OrganizationClaimCell[] = [];
  for (const cell of cells) {
    const claim = at.get(cell.id);
    if (claim) (cell.held ? located : stale).push({ cell, claim });
    else if (cell.held) unlocated.push(cell);
  }
  const mapOnly = claims.filter((claim) => claim.crewCells.length === 0 || claim.crewCells.some((cellId) => !known.has(cellId)));
  return { located, unlocated, stale, mapOnly };
}

/** Where one cell stands. */
export function claimCellState(state: ClaimCellsState, cellId: string): ClaimCellStateName {
  if (state.located.some((entry) => entry.cell.id === cellId)) return "located";
  if (state.stale.some((entry) => entry.cell.id === cellId)) return "stale";
  if (state.unlocated.some((cell) => cell.id === cellId)) return "unlocated";
  return "open";
}

export interface ClaimMarkChange {
  readonly cellId: string;
  readonly label: string;
  readonly held: boolean;
}

/** What marking some cells does to the sheet: the patch to write and the summary before and after. */
export interface ClaimMarksPreview {
  readonly changes: readonly ClaimMarkChange[];
  readonly patch: Record<string, unknown>;
  readonly before: OrganizationClaimsSummary;
  readonly after: OrganizationClaimsSummary;
}

/**
 * The sheet change of marking each of `marks` in turn, or null when none of them changes the
 * sheet (all already as asked, always held, or unknown). The patch holds every key the marks
 * touched, computed one mark after the other.
 */
export function previewClaimMarks(
  adapter: OrganizationClaimsAdapter,
  data: Readonly<Record<string, unknown>>,
  marks: readonly { readonly cellId: string; readonly held: boolean }[],
  locale: string,
): ClaimMarksPreview | null {
  const labels = new Map(adapter.listCells(data, locale).map((cell) => [cell.id, cell.label]));
  let current: Record<string, unknown> = { ...data };
  let patch: Record<string, unknown> = {};
  const changes: ClaimMarkChange[] = [];
  for (const { cellId, held } of marks) {
    const step = adapter.mark(current, cellId, held);
    if (!step) continue;
    current = { ...current, ...step };
    patch = { ...patch, ...step };
    changes.push({ cellId, label: labels.get(cellId) ?? cellId, held });
  }
  if (changes.length === 0) return null;
  return { changes, patch, before: adapter.summarize(data), after: adapter.summarize(current) };
}
