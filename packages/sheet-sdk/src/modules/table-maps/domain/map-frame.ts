/**
 * A framed part of a table map, exported to a new whiteboard (ADR 0023 §匯出到白板).
 *
 * The board stores no base art: the frame is an image element whose `fileId` carries the reserved
 * prefix `skald-map:`, and whose `customData` holds a `MapFrameRef`: which map and source, the
 * framed rectangle in the source's normalized coordinates, and the overlay frozen at export time
 * (claim colours with holder references, and the markers' positions and the GM's own labels).
 * Never a place name, an entry's text or a faction's name. Every viewer's client draws the art
 * from that reference with their own read rights; Notebooks strips reserved files before any
 * write, so neither the scene nor the thumbnail holds the art.
 *
 * The overlay is the exporter's projection minus every GM-only item, for a GM as for a player
 * (Q6 A): a board is read by the whole table, spectators included. Markers become movable board
 * elements (Q7 A); "refresh from map" replaces only the frozen overlay of the background (Q8 A).
 *
 * `customData` is board data any member can write, so `parseMapFrameRef` checks every field.
 */
import type { MapSourceRef } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import { roundCoordinate, type MapFrame, type NormalizedPoint } from "./coordinates";
import { isPlaceId } from "./places";
import { isMapSourceRef } from "./source-ref";
import {
  CLAIM_ROLES, MAP_LIMITS, MARKER_ICONS,
  type ClaimRole, type MarkerIcon, type OpenTableMap,
} from "./view";

/** The `fileId` prefix of every image a viewer's client draws itself; shared with Notebooks by value. */
export const MAP_FRAME_PREFIX = "skald-map:";
/** The `customData` key of a frame's image element. */
export const MAP_FRAME_DATA = "skaldMapFrame";
/** The `customData` key of a marker element exported with a frame. */
export const MAP_MARKER_DATA = "skaldMapMarker";
export const MAP_FRAME_VERSION = 1;

/** The smallest side a frame may have, as a share of the source's frame. */
export const MIN_FRAME_SIDE = 0.01;
/** The longest side, in board units, a new frame is laid out at. */
export const FRAME_BOARD_SIDE = 960;

/** A rectangle of the source's frame: `u0 < u1`, `v0 < v1`, all in [0, 1]. */
export interface MapFrameRect {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

/** A claim's holder as the export stores it: a reference, never a name a source provides. */
export type FrozenHolder =
  /** An organization sheet of the table; its id is not stored (frames written before kept it). */
  | { readonly kind: "organization"; readonly organizationId: string | null }
  | { readonly kind: "faction"; readonly factionId: string }
  /** Free text the GM wrote at this table. */
  | { readonly kind: "text"; readonly text: string };

export interface FrozenClaim {
  readonly placeId: string;
  readonly role: ClaimRole;
  readonly colour: string | null;
  readonly holder: FrozenHolder;
}

export interface FrozenMarker {
  readonly id: string;
  readonly u: number;
  readonly v: number;
  /** The GM's own label. */
  readonly label: string;
  readonly icon: MarkerIcon;
  readonly colour: string | null;
}

export interface FrozenOverlay {
  readonly claims: readonly FrozenClaim[];
  readonly markers: readonly FrozenMarker[];
}

export interface MapFrameRef {
  readonly v: typeof MAP_FRAME_VERSION;
  /** The table map; null when the source had no row at this table when it was framed. */
  readonly mapId: string | null;
  readonly source: MapSourceRef;
  readonly rect: MapFrameRect;
  /** Width over height of the framed part, in the source's own units. */
  readonly aspect: number;
  readonly overlay: FrozenOverlay;
  /** When the overlay was frozen (ISO 8601). */
  readonly frozenAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLOUR = /^#[0-9a-f]{6}$/i;
const FACTION = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_CLAIMS = 2000;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The rectangle two corners span, clamped to the source and rounded as stored; null when too small. */
export function frameRect(a: NormalizedPoint, b: NormalizedPoint): MapFrameRect | null {
  const u0 = roundCoordinate(clamp(Math.min(a.u, b.u))), u1 = roundCoordinate(clamp(Math.max(a.u, b.u)));
  const v0 = roundCoordinate(clamp(Math.min(a.v, b.v))), v1 = roundCoordinate(clamp(Math.max(a.v, b.v)));
  if (![u0, u1, v0, v1].every(Number.isFinite)) return null;
  if (u1 - u0 < MIN_FRAME_SIDE || v1 - v0 < MIN_FRAME_SIDE) return null;
  return { u0, v0, u1, v1 };
}

/** Width over height of `rect` in the source's own units. */
export function frameAspect(frame: MapFrame, rect: MapFrameRect): number {
  return ((rect.u1 - rect.u0) * frame[2]) / ((rect.v1 - rect.v0) * frame[3]);
}

export function inFrame(rect: MapFrameRect, point: NormalizedPoint): boolean {
  return point.u >= rect.u0 && point.u <= rect.u1 && point.v >= rect.v0 && point.v <= rect.v1;
}

/**
 * The overlay a board freezes: the map's claims and the markers inside the frame as this caller's
 * view has them, without anything GM-only (a GM's view marks those; a player's has none), and
 * nothing at all from a map the GM made GM-only.
 */
export function freezeOverlay(map: OpenTableMap | null, rect: MapFrameRect): FrozenOverlay {
  // A GM-only map is GM-only as a whole: nothing on it goes on a board, whatever its items say.
  if (!map || map.visibility === "gm") return { claims: [], markers: [] };
  const claims = map.claims.filter((claim) => claim.visibility !== "gm").map((claim): FrozenClaim => ({
    placeId: claim.placeId,
    role: claim.role,
    colour: claim.colour,
    // Never the sheet's id: a board reaches readers who may not read that organization sheet.
    holder: claim.holder.kind === "organization" ? { kind: "organization", organizationId: null }
      : claim.holder.kind === "faction" ? { kind: "faction", factionId: claim.holder.factionId }
        : { kind: "text", text: claim.holder.text },
  }));
  const markers = map.markers.filter((marker) => marker.visibility !== "gm" && inFrame(rect, marker)).map((marker): FrozenMarker => ({
    id: marker.id, u: marker.u, v: marker.v, label: marker.label, icon: marker.icon, colour: marker.colour,
  }));
  return { claims, markers };
}

/** Place id → colour the background shows: the control holder's, else the first coloured claim's. */
export function overlayColours(overlay: FrozenOverlay): ReadonlyMap<string, string> {
  const colours = new Map<string, string>();
  for (const placeId of new Set(overlay.claims.map((claim) => claim.placeId))) {
    const here = overlay.claims.filter((claim) => claim.placeId === placeId);
    const colour = here.find((claim) => claim.role === "control")?.colour ?? here.find((claim) => claim.colour)?.colour ?? null;
    if (colour) colours.set(placeId, colour);
  }
  return colours;
}

export function mapFrameRef(input: {
  mapId: string | null; source: MapSourceRef; rect: MapFrameRect; frame: MapFrame; overlay: FrozenOverlay; at: Date;
}): MapFrameRef {
  return {
    v: MAP_FRAME_VERSION, mapId: input.mapId, source: input.source, rect: input.rect,
    aspect: frameAspect(input.frame, input.rect), overlay: input.overlay, frozenAt: input.at.toISOString(),
  };
}

/**
 * The board file id of a frame: `skald-map:<mapId>:<u0>,<v0>,<u1>,<v1>:<nonce>`. The map is
 * `source` before the table has a row for it. The nonce makes every export and refresh its own
 * file, so a viewer's client redraws when the frozen overlay changes.
 */
export function mapFrameFileId(ref: Pick<MapFrameRef, "mapId" | "rect">, nonce: string): string {
  const { u0, v0, u1, v1 } = ref.rect;
  return `${MAP_FRAME_PREFIX}${ref.mapId ?? "source"}:${u0},${v0},${u1},${v1}:${nonce}`;
}

export function isMapFrameFileId(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(MAP_FRAME_PREFIX);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const unit = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const colour = (value: unknown): value is string | null => value === null || (typeof value === "string" && COLOUR.test(value));
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;

function parseHolder(value: unknown): FrozenHolder | null {
  if (!record(value)) return null;
  if (value.kind === "organization" && (value.organizationId === null || (typeof value.organizationId === "string" && UUID.test(value.organizationId)))) {
    return { kind: "organization", organizationId: value.organizationId };
  }
  if (value.kind === "faction" && typeof value.factionId === "string" && value.factionId.length <= 60 && FACTION.test(value.factionId)) {
    return { kind: "faction", factionId: value.factionId };
  }
  if (value.kind === "text" && text(value.text, MAP_LIMITS.holderText)) return { kind: "text", text: value.text };
  return null;
}

function parseClaim(value: unknown): FrozenClaim | null {
  if (!record(value) || !isPlaceId(value.placeId) || !(CLAIM_ROLES as readonly unknown[]).includes(value.role) || !colour(value.colour)) return null;
  const holder = parseHolder(value.holder);
  return holder ? { placeId: value.placeId, role: value.role as ClaimRole, colour: value.colour, holder } : null;
}

function parseMarker(value: unknown): FrozenMarker | null {
  if (!record(value) || typeof value.id !== "string" || !UUID.test(value.id) || !unit(value.u) || !unit(value.v)) return null;
  if (!text(value.label, MAP_LIMITS.label) || !(MARKER_ICONS as readonly unknown[]).includes(value.icon) || !colour(value.colour)) return null;
  return { id: value.id, u: value.u, v: value.v, label: value.label, icon: value.icon as MarkerIcon, colour: value.colour };
}

function parseRect(value: unknown): MapFrameRect | null {
  if (!record(value) || !unit(value.u0) || !unit(value.v0) || !unit(value.u1) || !unit(value.v1)) return null;
  if (value.u1 - value.u0 < MIN_FRAME_SIDE || value.v1 - value.v0 < MIN_FRAME_SIDE) return null;
  return { u0: value.u0, v0: value.v0, u1: value.u1, v1: value.v1 };
}

function list<T>(value: unknown, max: number, parse: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const items = value.map(parse);
  return items.every((item): item is T => item !== null) ? items : null;
}

/** A frame image element's `customData`, checked field by field; null for anything else. */
export function parseMapFrameRef(customData: unknown): MapFrameRef | null {
  const value = record(customData) ? customData[MAP_FRAME_DATA] : undefined;
  if (!record(value) || value.v !== MAP_FRAME_VERSION) return null;
  if (!(value.mapId === null || (typeof value.mapId === "string" && UUID.test(value.mapId)))) return null;
  if (!isMapSourceRef(value.source)) return null;
  const rect = parseRect(value.rect);
  const aspect = value.aspect;
  if (!rect || typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0 || aspect > 1000 || aspect < 0.001) return null;
  if (typeof value.frozenAt !== "string" || Number.isNaN(Date.parse(value.frozenAt))) return null;
  const overlay = value.overlay;
  if (!record(overlay)) return null;
  const claims = list(overlay.claims, MAX_CLAIMS, parseClaim);
  const markers = list(overlay.markers, MAP_LIMITS.markersPerMap, parseMarker);
  if (!claims || !markers) return null;
  const { origin, owner, map } = value.source;
  return {
    v: MAP_FRAME_VERSION, mapId: value.mapId, source: { origin, owner, map }, rect, aspect,
    overlay: { claims, markers }, frozenAt: value.frozenAt,
  };
}

/** A frame's size on the board: the longer side `FRAME_BOARD_SIDE`. */
export function frameBoardSize(aspect: number): { width: number; height: number } {
  return aspect >= 1
    ? { width: FRAME_BOARD_SIDE, height: Math.round(FRAME_BOARD_SIDE / aspect) }
    : { width: Math.round(FRAME_BOARD_SIDE * aspect), height: FRAME_BOARD_SIDE };
}

/** One item a new board receives; Notebooks turns them into its own elements. */
export type MapFrameDropItem =
  | {
    readonly kind: "image";
    readonly fileId: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    /** Locked: the base art and turf are the board's background (Q7 A). */
    readonly locked: true;
    readonly customData: Record<string, unknown>;
  }
  | {
    readonly kind: "marker";
    /** The marker's point on the board. */
    readonly x: number;
    readonly y: number;
    readonly label: string;
    readonly icon: MarkerIcon;
    readonly colour: string | null;
    readonly customData: Record<string, unknown>;
  };

export interface MapFrameDrop {
  readonly title: string;
  readonly items: readonly MapFrameDropItem[];
}

/** What a new board receives for `ref`: the locked background image and one movable element per marker. */
export function mapFrameDrop(ref: MapFrameRef, title: string, nonce: string): MapFrameDrop {
  const { width, height } = frameBoardSize(ref.aspect);
  const { u0, v0, u1, v1 } = ref.rect;
  const image: MapFrameDropItem = {
    kind: "image", fileId: mapFrameFileId(ref, nonce), x: 0, y: 0, width, height, locked: true,
    customData: { [MAP_FRAME_DATA]: ref },
  };
  const markers = ref.overlay.markers.map((marker): MapFrameDropItem => ({
    kind: "marker",
    x: Math.round(((marker.u - u0) / (u1 - u0)) * width),
    y: Math.round(((marker.v - v0) / (v1 - v0)) * height),
    label: marker.label, icon: marker.icon, colour: marker.colour,
    customData: { [MAP_MARKER_DATA]: { mapId: ref.mapId, markerId: marker.id } },
  }));
  return { title, items: [image, ...markers] };
}

/** The same frame with a newly frozen overlay (and the table map's id once it has one). */
export function refreshedRef(ref: MapFrameRef, mapId: string | null, overlay: FrozenOverlay, at: Date): MapFrameRef {
  return { ...ref, mapId: mapId ?? ref.mapId, overlay, frozenAt: at.toISOString() };
}

export type MapFrameExportResult =
  | { readonly ok: true; readonly boardId: string }
  | { readonly ok: false; readonly code: "forbidden" | "limit" | "failed" };

/**
 * Where an exported frame goes: a new whiteboard at the table, opened for the exporter. The host
 * lends it (Notebooks' drop port, through the session) to callers who may create one; Table Maps
 * does not know whiteboards.
 */
export interface MapFrameBoardTarget {
  drop(drop: MapFrameDrop): Promise<MapFrameExportResult>;
}
