/**
 * A table's maps as a forest (ADR 0029 §地圖中的地圖, §可見性與地圖樹): each map has at most one
 * parent map, optionally anchored at one of the parent's places (a landmark); ordering is per
 * sibling set. The server's trigger and `table_maps_execute` hold the same rules; these pure
 * functions let the 地圖 tab offer only moves the server will take, and the SDK's in-memory
 * transport run the same commands without a database.
 *
 * A child may instead hang on one of the table's markers of the parent (ADR 0029): a map has one anchor at most, a place or a marker.
 *
 * Rules: no cycle; at most six levels, the top one included; a public map's parent is public; a
 * live (not archived) map's parent is live; one live child per landmark and per marker.
 */
import type { MapVisibility } from "./view";

export const MAP_TREE_MAX_DEPTH = 6;

/** What the tree needs of a map row; every `TableMapRow` fits. */
export interface MapTreeRow {
  readonly id: string;
  readonly parentMapId?: string | null;
  readonly parentPlaceId?: string | null;
  /** A marker of the parent map; null for a child on no marker (or one the viewer is not sent). */
  readonly parentMarkerId?: string | null;
  /** The position among siblings; a locked row has none and sorts last, in the server's order. */
  readonly sortOrder?: number;
  /** GM runners only; a non-GM's rows are all public. */
  readonly visibility?: MapVisibility;
  readonly archivedAt?: string | null;
}

export interface MapTreeNode<Row extends MapTreeRow> {
  readonly row: Row;
  /** 1 at the top level. */
  readonly depth: number;
  readonly children: readonly MapTreeNode<Row>[];
}

/** Why a move or a visibility is refused, with the server's DETAIL words. */
export type MapTreeRefusal = "cycle" | "depth" | "parent_hidden" | "parent_archived" | "place_taken" | "parent";

/** What a child hangs on in its parent: a place (a landmark) or one of the table's markers. */
export type MapAnchor = { readonly kind: "place" | "marker"; readonly id: string };

/** A row's anchor, or null for a child on neither (and for a top-level map). */
export function anchorOf(row: MapTreeRow): MapAnchor | null {
  if (!row.parentMapId) return null;
  if (row.parentPlaceId) return { kind: "place", id: row.parentPlaceId };
  if (row.parentMarkerId) return { kind: "marker", id: row.parentMarkerId };
  return null;
}

/** The command fields that put a map on `anchor` (both null for none). */
export function anchorFields(anchor: MapAnchor | null): { readonly parentPlaceId: string | null; readonly parentMarkerId: string | null } {
  return { parentPlaceId: anchor?.kind === "place" ? anchor.id : null, parentMarkerId: anchor?.kind === "marker" ? anchor.id : null };
}

/** `anchorFields` for a command that may leave `parentMarkerId` out (a client before the marker anchor sent none). */
export function anchorCommandFields(anchor: MapAnchor | null): { readonly parentPlaceId: string | null; readonly parentMarkerId?: string } {
  return anchor?.kind === "marker" ? { parentPlaceId: null, parentMarkerId: anchor.id } : { parentPlaceId: anchor?.id ?? null };
}

const sameAnchor = (row: MapTreeRow, anchor: MapAnchor) =>
  anchor.kind === "place" ? row.parentPlaceId === anchor.id : row.parentMarkerId === anchor.id;

const parentOf = (row: MapTreeRow) => row.parentMapId ?? null;
const live = (row: MapTreeRow) => !row.archivedAt;
const visibilityOf = (row: MapTreeRow): MapVisibility => row.visibility ?? "public";

/** Siblings in their order: `sortOrder`, then the order the rows came in. */
function ordered<Row extends MapTreeRow>(rows: readonly Row[], all: readonly Row[]): Row[] {
  const index = new Map(all.map((row, at) => [row.id, at]));
  return [...rows].sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER)
    || index.get(a.id)! - index.get(b.id)!);
}

/** The rows whose parent is `parentId` (null: the top level), in sibling order. */
export function childrenOf<Row extends MapTreeRow>(rows: readonly Row[], parentId: string | null): Row[] {
  return ordered(rows.filter((row) => parentOf(row) === parentId), rows);
}

/**
 * The forest: roots (and any row whose parent is not among `rows`, as a GM's archived map under an
 * archived parent another GM cannot read) with their children, depth first.
 */
export function buildForest<Row extends MapTreeRow>(rows: readonly Row[]): MapTreeNode<Row>[] {
  const ids = new Set(rows.map((row) => row.id));
  const byParent = new Map<string, Row[]>();
  for (const row of rows) {
    const parent = parentOf(row);
    if (parent !== null && ids.has(parent)) byParent.set(parent, [...byParent.get(parent) ?? [], row]);
  }
  const seen = new Set<string>();
  const grow = (row: Row, depth: number): MapTreeNode<Row> => {
    seen.add(row.id);
    const children = ordered(byParent.get(row.id) ?? [], rows).filter((child) => !seen.has(child.id));
    return { row, depth, children: children.map((child) => grow(child, depth + 1)) };
  };
  const roots = ordered(rows.filter((row) => parentOf(row) === null || !ids.has(parentOf(row)!)), rows).map((row) => grow(row, 1));
  // A cycle cannot reach the server, but a broken input still shows every row once.
  for (const row of rows) if (!seen.has(row.id)) roots.push(grow(row, 1));
  return roots;
}

/** The forest's rows depth first, each with its depth. */
export function flattenForest<Row extends MapTreeRow>(forest: readonly MapTreeNode<Row>[]): { row: Row; depth: number }[] {
  return forest.flatMap((node) => [{ row: node.row, depth: node.depth }, ...flattenForest(node.children)]);
}

/** From the top level down to `mapId`, both included; empty for a row not in `rows`. */
export function mapPath<Row extends MapTreeRow>(rows: readonly Row[], mapId: string): Row[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const path: Row[] = [];
  for (let row = byId.get(mapId); row && !path.includes(row); row = byId.get(parentOf(row) ?? "")) path.unshift(row);
  return path;
}

/**
 * The part of `mapPath` a viewer can walk: from below the nearest ancestor they cannot open (a
 * locked map) down to `mapId`. The breadcrumb never leads into a map the viewer cannot read
 * (ADR 0029: such a parent is not named; the server sends a non-GM none, a GM still gets it).
 */
export function openPath<Row extends MapTreeRow & { readonly locked?: boolean }>(rows: readonly Row[], mapId: string): Row[] {
  const path = mapPath(rows, mapId);
  let from = path.length - 1;
  while (from > 0 && !path[from - 1]!.locked) from -= 1;
  return path.slice(Math.max(from, 0));
}

/** Every map below `mapId`, depth first. */
export function descendantsOf<Row extends MapTreeRow>(rows: readonly Row[], mapId: string): Row[] {
  const found: Row[] = [];
  const visit = (id: string) => {
    for (const child of childrenOf(rows, id)) {
      if (found.includes(child) || child.id === mapId) continue;
      found.push(child);
      visit(child.id);
    }
  };
  visit(mapId);
  return found;
}

/** The levels of `mapId`'s subtree, itself included (1 for a map without children). */
export function subtreeHeight(rows: readonly MapTreeRow[], mapId: string): number {
  const below = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    return 1 + Math.max(0, ...rows.filter((row) => parentOf(row) === id).map((row) => below(row.id, seen)));
  };
  return below(mapId, new Set());
}

/** The live child of the map `parentId` anchored at `anchor` (a place id reads as a place). */
export function childAt<Row extends MapTreeRow>(rows: readonly Row[], parentId: string, anchor: MapAnchor | string): Row | undefined {
  const at: MapAnchor = typeof anchor === "string" ? { kind: "place", id: anchor } : anchor;
  return rows.find((row) => parentOf(row) === parentId && sameAnchor(row, at) && live(row));
}

/** The live children of `parentId` that sit on a landmark, by place id. */
export function landmarkChildren<Row extends MapTreeRow>(rows: readonly Row[], parentId: string): ReadonlyMap<string, Row> {
  return new Map(rows.filter((row) => parentOf(row) === parentId && row.parentPlaceId && live(row))
    .map((row) => [row.parentPlaceId!, row]));
}

/** The live children of `parentId` that hang on one of its markers, by marker id. */
export function markerChildren<Row extends MapTreeRow>(rows: readonly Row[], parentId: string): ReadonlyMap<string, Row> {
  return new Map(rows.filter((row) => parentOf(row) === parentId && !row.parentPlaceId && row.parentMarkerId && live(row))
    .map((row) => [row.parentMarkerId!, row]));
}

/**
 * Whether `mapId` may go under `parentId` (null: the top level) at `anchor` (a place id reads as a
 * place; null: no anchor): the server's refusal it would meet, or null. Whether a marker is on
 * that parent and the table's is the caller's to know (the rows carry no markers).
 */
export function checkParent(rows: readonly MapTreeRow[], mapId: string, parentId: string | null, anchor: MapAnchor | string | null): MapTreeRefusal | null {
  const map = rows.find((row) => row.id === mapId);
  if (parentId === null) return anchor === null ? null : "parent";
  if (parentId === mapId) return "cycle";
  const parent = rows.find((row) => row.id === parentId);
  if (!parent || !map) return "parent";
  if (!live(parent) && live(map)) return "parent_archived";
  if (mapPath(rows, parentId).some((row) => row.id === mapId)) return "cycle";
  if (mapPath(rows, parentId).length + subtreeHeight(rows, mapId) > MAP_TREE_MAX_DEPTH) return "depth";
  if (visibilityOf(map) === "public" && visibilityOf(parent) === "gm") return "parent_hidden";
  if (anchor !== null) {
    const holder = childAt(rows, parentId, anchor);
    if (holder && holder.id !== mapId) return "place_taken";
  }
  return null;
}

/** Whether `mapId` may take `visibility`: a public map needs a public parent. */
export function checkVisibility(rows: readonly MapTreeRow[], mapId: string, visibility: MapVisibility): MapTreeRefusal | null {
  const map = rows.find((row) => row.id === mapId);
  const parent = map && parentOf(map) ? rows.find((row) => row.id === parentOf(map)) : undefined;
  return visibility === "public" && parent && visibilityOf(parent) === "gm" ? "parent_hidden" : null;
}

/** The public maps below `mapId` that hiding it hides too (archived ones included). */
export function hiddenWith<Row extends MapTreeRow>(rows: readonly Row[], mapId: string): Row[] {
  return descendantsOf(rows, mapId).filter((row) => visibilityOf(row) === "public");
}

/**
 * Where the children of a map that is removed (`liveOnly` false) or archived (`liveOnly` true) go:
 * to its parent, or the top level, without a landmark, after the siblings there. An archived child
 * of an archived map keeps its parent, so a restore finds its way back.
 */
export function liftedChildren<Row extends MapTreeRow>(rows: readonly Row[], mapId: string, liveOnly: boolean): {
  readonly id: string; readonly parentMapId: string | null;
}[] {
  const map = rows.find((row) => row.id === mapId);
  if (!map) return [];
  return childrenOf(rows, mapId).filter((row) => !liveOnly || live(row)).map((row) => ({ id: row.id, parentMapId: parentOf(map) }));
}

/**
 * Where an archived map goes back to: under its nearest live ancestor (or the top level), on its
 * landmark or marker only when that is still its own parent and no live map took the anchor
 * meanwhile.
 */
export function restoredPlace(rows: readonly MapTreeRow[], mapId: string): {
  readonly parentMapId: string | null; readonly parentPlaceId: string | null; readonly parentMarkerId: string | null;
} {
  const map = rows.find((row) => row.id === mapId);
  if (!map) return { parentMapId: null, ...anchorFields(null) };
  const ancestors = mapPath(rows, mapId).slice(0, -1).reverse();
  const parent = ancestors.find(live) ?? null;
  const parentMapId = parent?.id ?? null;
  const anchor = anchorOf(map);
  const own = parentMapId !== null && parentMapId === parentOf(map) && anchor && !childAt(rows, parentMapId, anchor);
  return { parentMapId, ...anchorFields(own ? anchor : null) };
}
