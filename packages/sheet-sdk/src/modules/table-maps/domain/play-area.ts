/**
 * A world map's play areas (遊戲範圍, ADR 0034): the parts of a world-catalogue map a
 * table plays on. A map has an ordered list of them; each viewer sees one at a time (their own
 * choice, the first by default) and the map is cropped to it: nothing outside is drawn, panned to
 * or listed, and the viewer's default view is the area. Markers, claims and notes stay the map's,
 * shared by every area: one in an overlap shows in both.
 *
 * The area never changes the map's coordinate frame. It is stored as shares of the whole map, like
 * every marker, place anchor, claim, broadcast frame and child anchor, and the camera takes it as
 * a separate bounds rectangle. Data outside a smaller area is kept untouched and only not shown;
 * a larger area shows it again.
 */
import { isUnitCoordinate, roundCoordinate, type MapFrame, type NormalizedPoint } from "./coordinates";
import type { Rect } from "./map-camera";
import type { ViewFrame } from "./map-view";
import type { MapSource } from "./source-model";
import { visibleReadings, type ShownSource } from "./source-places";
import { sourceFrame } from "./source";
import type { OpenTableMap } from "./view";

/** Shares of the whole map: `0 <= u0 < u1 <= 1`, `0 <= v0 < v1 <= 1` (the database's check). */
export interface PlayArea {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export const WHOLE_MAP: PlayArea = { u0: 0, v0: 0, u1: 1, v1: 1 };
/** The smallest side of an area the picker saves, as a share of the map (the whiteboard frame's too). */
export const MIN_AREA_SIDE = 0.01;

const KEYS = ["u0", "v0", "u1", "v1"] as const;
const stored = (value: unknown): value is number => isUnitCoordinate(value) && value === roundCoordinate(value);

/** The area as the server sends it; null for anything else, so a bad area shows the whole map. */
export function parsePlayArea(value: unknown): PlayArea | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).length !== KEYS.length || !KEYS.every((key) => stored(raw[key]))) return null;
  const { u0, v0, u1, v1 } = raw as unknown as PlayArea;
  return u0 < u1 && v0 < v1 ? { u0, v0, u1, v1 } : null;
}

export function isWholeMap(area: PlayArea): boolean {
  return area.u0 === 0 && area.v0 === 0 && area.u1 === 1 && area.v1 === 1;
}

/**
 * One of a map's play areas, which may overlap and are switched between like maps:
 * a rectangle with an id the client mints (each viewer remembers their current area by it) and an
 * optional name. A map has up to `MAX_PLAY_AREAS`, in the GM's order; none is the whole map.
 */
export interface NamedPlayArea extends PlayArea {
  readonly id: string;
  /** Trimmed, 1..`MAX_AREA_NAME` characters (code points, as PostgreSQL counts); null for an unnamed area (the UI numbers it). */
  readonly name: string | null;
}

export const MAX_PLAY_AREAS = 12;
export const MAX_AREA_NAME = 40;
const AREA_KEYS = ["id", "name", ...KEYS] as const;
const AREA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A name as stored: trimmed, and a blank one is no name (the database does the same). */
export function areaName(name: string | null): string | null {
  const trimmed = name?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function parseNamedArea(value: unknown): NamedPlayArea | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).length !== AREA_KEYS.length || !AREA_KEYS.every((key) => Object.hasOwn(raw, key))) return null;
  const { id, name, u0, v0, u1, v1 } = raw;
  if (typeof id !== "string" || !AREA_ID.test(id)) return null;
  if (name !== null && (typeof name !== "string" || name !== areaName(name) || [...name].length > MAX_AREA_NAME)) return null;
  const rect = parsePlayArea({ u0, v0, u1, v1 });
  return rect && { id, name: name as string | null, ...rect };
}

/** The areas as the server sends them; an empty list for anything else, so a bad list shows the whole map. */
export function parsePlayAreas(value: unknown): readonly NamedPlayArea[] {
  if (!Array.isArray(value) || value.length > MAX_PLAY_AREAS) return [];
  const areas = value.map(parseNamedArea);
  if (areas.some((area) => !area) || new Set(areas.map((area) => area!.id)).size !== areas.length) return [];
  return areas as NamedPlayArea[];
}

const NO_AREAS: readonly NamedPlayArea[] = [];

/** The areas a map offers: only a world-catalogue source takes them (ADR 0034 §遊戲範圍). */
export function playAreasOf(source: Pick<MapSource, "catalogue">, map: Pick<OpenTableMap, "areas"> | null): readonly NamedPlayArea[] {
  return source.catalogue === "world" ? map?.areas ?? NO_AREAS : NO_AREAS;
}

/** The command that replaces the whole list; an empty list is the whole map. */
export function areasCommand(mapId: string, areas: readonly NamedPlayArea[], streetStyle?: OpenTableMap["streetStyle"]) {
  return { kind: "map.set_areas", mapId, ...(streetStyle ? { streetStyle } : {}),
    areas: areas.map(({ id, name, u0, v0, u1, v1 }) => ({ id, name: areaName(name), u0, v0, u1, v1 })) } as const;
}

/** The area a viewer sees: the one they chose while it exists, else the first; null for the whole map. */
export function currentArea(areas: readonly NamedPlayArea[], chosen: string | null): NamedPlayArea | null {
  return areas.find((area) => area.id === chosen) ?? areas[0] ?? null;
}

/**
 * The area to show for a target (a place, a marker, a broadcast view, a focus) at any of `points`:
 * the current area when it holds one, else the first area in order that does. A target in no area
 * stays hidden and the area does not change.
 */
export function areaFor(areas: readonly NamedPlayArea[], current: string | null, points: readonly NormalizedPoint[]): string | null {
  const now = currentArea(areas, current);
  if (!now || points.some((point) => inArea(now, point))) return now?.id ?? null;
  return areas.find((area) => points.some((point) => inArea(area, point)))?.id ?? now.id;
}

/** Where a rectangle in shares (a focus frame) is: its centre. */
export function rectCentre(rect: PlayArea): NormalizedPoint {
  return { u: (rect.u0 + rect.u1) / 2, v: (rect.v0 + rect.v1) / 2 };
}

/** Where a broadcast view (centre and size in shares) is: its centre. */
export function viewCentre(view: ViewFrame): NormalizedPoint {
  return { u: view.u, v: view.v };
}

/** The area in the art's own units. */
export function areaRect(frame: MapFrame, area: PlayArea): Rect {
  const [x, y, width, height] = frame;
  return { x: x + area.u0 * width, y: y + area.v0 * height, width: (area.u1 - area.u0) * width, height: (area.v1 - area.v0) * height };
}

/** Whether a stored point is in the area, its edges included. */
export function inArea(area: PlayArea, point: NormalizedPoint): boolean {
  return point.u >= area.u0 && point.u <= area.u1 && point.v >= area.v0 && point.v <= area.v1;
}

/** An edge (`n`, `e`, `s`, `w`) or a corner (`ne`, `se`, `sw`, `nw`) of the picker's outline. */
export type AreaHandle = "n" | "e" | "s" | "w" | "ne" | "se" | "sw" | "nw";
export const AREA_HANDLES: readonly AreaHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The source's places whose anchor is in the area: what the map draws, lists, searches and jumps to. */
export function shownInArea(shown: ShownSource, area: PlayArea): ShownSource {
  const rect = areaRect(sourceFrame(shown.source), area);
  const places = new Map([...shown.places].filter(([, place]) => place.anchor.x >= rect.x && place.anchor.x <= rect.x + rect.width
    && place.anchor.y >= rect.y && place.anchor.y <= rect.y + rect.height));
  return { ...shown, places, ...visibleReadings(places, shown.unplaced?.values()) };
}

/**
 * The table's map as the area shows it: markers in the area, and the claims and notes of the
 * places it shows (`places`, from `shownInArea`). Nothing is changed or dropped from the table's
 * data; this is for drawing and lists only.
 */
export function mapInArea(map: OpenTableMap, area: PlayArea, places: ReadonlyMap<string, unknown>): OpenTableMap {
  return {
    ...map,
    markers: map.markers.filter((marker) => inArea(area, marker)),
    claims: map.claims.filter((claim) => places.has(claim.placeId)),
    notes: map.notes.filter((note) => places.has(note.placeId)),
  };
}

/**
 * What a map shows of `shown` under the play area `area` (null for the whole map): the places
 * inside, the area in the art's units, and whether a layer's node is inside. It depends on the
 * source and the area only, never on the table's markers, so an unrelated map update keeps the
 * board's bounds and camera frame (filter the map itself with `mapInArea`).
 */
export function areaShown(shown: ShownSource, area: PlayArea | null): {
  readonly rect: Rect | null; readonly shown: ShownSource;
  /** Whether a layer's node (on a place, or at a point) is inside: the search lists only those. */
  has(at: { readonly placeId: string } | NormalizedPoint): boolean;
} {
  if (!area) return { rect: null, shown, has: () => true };
  const inside = shownInArea(shown, area);
  return { rect: areaRect(sourceFrame(shown.source), area), shown: inside,
    has: (at) => "placeId" in at ? inside.places.has(at.placeId) : inArea(area, at) };
}
