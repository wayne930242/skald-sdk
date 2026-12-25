/**
 * A table's maps as `table_maps_view` projects them for the caller (ADR 0023
 * §桌上資料): the maps the caller sees, each with its markers, claims (turf) and place notes, and for a
 * GM runner the table's organizations to pick holders from. The server decides what a player sees:
 * a player's view has no GM-only map, marker, claim or note, and no `visibility` field at all. A
 * map of an extension the caller does not read arrives as `{ id, locked: true }` only.
 */
import { isMapScale, type MapScale } from './scale';
import { parseStoredView, type StoredView } from "./map-view";
import { isPlaceId } from "./places";
import type { MapSourceRef } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import { isMapSourceId, isMapSourceRef } from "./source-ref";
import { parseCustomMapParts, type CustomMapParts } from "./custom-map";
import { parseLocation, type CharacterLocation } from "./locations";
import { isStreetStyle, type StreetStyle } from "./vector-layers";
import { parsePlayAreas, type NamedPlayArea } from "./play-area";

export const MAP_VISIBILITIES = ["public", "gm"] as const;
export type MapVisibility = (typeof MAP_VISIBILITIES)[number];

/** Stored keys shared by map commands, snapshots and frozen frames. */
export const MARKER_ICONS = ["pin", "skull", "coins", "eye", "flag", "home", "users", "star", "unknown", "rumor"] as const;
export type MarkerIcon = (typeof MARKER_ICONS)[number];

export const CLAIM_ROLES = ["control", "presence"] as const;
export type ClaimRole = (typeof CLAIM_ROLES)[number];

/** What a marker may point at; a page is retired: a note mentions a point instead. */
export const MARKER_REF_KINDS = ["organization", "faction"] as const;
export type MarkerRefKind = (typeof MARKER_REF_KINDS)[number];

export const MAP_LIMITS = {
  markersPerMap: 200,
  label: 60,
  holderText: 60,
  markerNote: 500,
  placeNote: 4000,
  title: 80,
  organizationName: 200,
} as const;

/** What a marker points at, as a GM writes it. */
export interface MarkerRefTarget {
  readonly kind: MarkerRefKind;
  readonly id: string;
}

/**
 * What a marker points at, as this caller sees it. An organization reference carries the sheet's
 * current name for whoever reads that sheet; for anyone else neither its id nor its name.
 */
export type MarkerRef =
  | { readonly kind: "organization"; readonly id: string | null; readonly name: string | null }
  | { readonly kind: "faction"; readonly id: string };

/** The reference a GM's edit starts from: null when the caller does not know its target. */
export function refTarget(ref: MarkerRef | null): MarkerRefTarget | null {
  return ref && ref.id !== null ? { kind: ref.kind, id: ref.id } : null;
}

export interface TableMapMarker {
  readonly id: string;
  readonly label: string;
  readonly icon: MarkerIcon;
  readonly colour: string | null;
  readonly note: string | null;
  readonly u: number;
  readonly v: number;
  readonly placeId: string | null;
  readonly ref: MarkerRef | null;
  readonly revision: number;
  /**
   * The player who placed it (ADR 0029 §玩家標記), null for a marker of the table; absent from a
   * server before player markers.
   */
  readonly ownerId?: string | null;
  /** GM runners only. */
  readonly visibility?: MapVisibility;
}

/** A claim's holder as this caller sees it. */
export type ClaimHolder =
  /** `organizationId` and `name` are null when the caller does not read that organization sheet. */
  | { readonly kind: "organization"; readonly organizationId: string | null; readonly name: string | null }
  | { readonly kind: "faction"; readonly factionId: string }
  | { readonly kind: "text"; readonly text: string };

export interface TableMapClaim {
  readonly id: string;
  readonly placeId: string;
  readonly role: ClaimRole;
  readonly colour: string | null;
  /** The organization sheet's claim cells located here; empty for every other holder. */
  readonly crewCells: readonly string[];
  readonly revision: number;
  readonly holder: ClaimHolder;
  /** GM runners only. */
  readonly visibility?: MapVisibility;
}

export interface TableMapNote {
  readonly placeId: string;
  readonly body: string;
  readonly revision: number;
  /** GM runners only; a player's notes are all public. */
  readonly visibility?: MapVisibility;
}

/**
 * Where a map sits in the table's tree (ADR 0029 §地圖中的地圖): its parent map and the landmark
 * on it, both null at the top level. A non-GM is only ever told of a parent he sees.
 */
export interface MapTreePlace {
  readonly parentMapId?: string | null;
  /** A place of the parent map; null for a child that sits on no landmark. */
  readonly parentPlaceId?: string | null;
  /**
   * One of the table's markers on the parent map, never with a place; null for a
   * child on no marker, and for a non-GM who is not sent that marker (the map stays under its parent).
   */
  readonly parentMarkerId?: string | null;
}

export interface LockedTableMap extends MapTreePlace {
  readonly id: string;
  readonly locked: true;
}

export interface OpenTableMap extends MapTreePlace {
  readonly scale?: MapScale;
  readonly view?: StoredView;
  /**
   * The play areas the GM set (ADR 0034 §遊戲範圍), in order, in shares of the whole map; absent
   * for the whole map. Only a world-catalogue source applies them (`playAreasOf`).
   */
  readonly areas?: readonly NamedPlayArea[];
  readonly streetStyle?: StreetStyle;
  readonly id: string;
  readonly locked: false;
  readonly origin: "system" | "extension" | "custom" | "shared";
  readonly sourceOwner: string | null;
  readonly sourceMap: string | null;
  readonly title: string | null;
  /** GM projection only; an archived map retains its visibility and contents. */
  readonly archivedAt?: string | null;
  readonly sortOrder: number;
  readonly revision: number;
  readonly markers: readonly TableMapMarker[];
  readonly claims: readonly TableMapClaim[];
  readonly notes: readonly TableMapNote[];
  /**
   * A custom map's image and places; absent on a source map. A generated one also
   * names its engine, with the recipe for GM runners only.
   */
  readonly custom?: CustomMapParts;
  /** GM runners only. */
  readonly visibility?: MapVisibility;
}

export type TableMapRow = LockedTableMap | OpenTableMap;

export interface TableOrganizationOption {
  readonly id: string;
  readonly name: string;
}

export interface TableMapsView {
  readonly isGm: boolean;
  readonly maps: readonly TableMapRow[];
  /** GM runners only; empty for everyone else. */
  readonly organizations: readonly TableOrganizationOption[];
  /**
   * Non-GMs only: sources the caller reads whose table map the GM made GM-only. The tab does not
   * offer them (ADR 0023 §地圖可見度); the server tells nothing else about those maps.
   */
  readonly hiddenSources: readonly MapSourceRef[];
  /**
   * Where the characters the caller reads are, on maps the caller sees open (ADR 0029 §角色所在地);
   * empty from a server before locations.
   */
  readonly locations: readonly CharacterLocation[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COLOUR = /^#[0-9a-f]{6}$/;

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("not an object");
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("not a list");
  return value;
}

function finite(value: unknown): number {
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) throw new Error("not a number");
  return number;
}

function oneOf<T extends string>(choices: readonly T[], value: unknown): T {
  if (typeof value !== "string" || !(choices as readonly string[]).includes(value)) throw new Error("unknown choice");
  return value as T;
}

/** Characters as Postgres counts them (code points). */
export function textLength(value: string): number {
  return [...value].length;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string" || textLength(value) < 1 || textLength(value) > max) throw new Error("bad text");
  return value;
}

function nullableText(value: unknown, max: number): string | null {
  return value === null || value === undefined ? null : text(value, max);
}

export function isMapUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function uuid(value: unknown): string {
  if (!isMapUuid(value)) throw new Error("bad id");
  return value;
}

export function isHolderSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 60 && SLUG.test(value);
}

function slug(value: unknown): string {
  if (!isHolderSlug(value)) throw new Error("bad slug");
  return value;
}

function place(value: unknown): string {
  if (!isPlaceId(value)) throw new Error("bad place");
  return value;
}

function colour(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !COLOUR.test(value)) throw new Error("bad colour");
  return value;
}

function visibility(value: unknown): { visibility?: MapVisibility } {
  return value === undefined ? {} : { visibility: oneOf(MAP_VISIBILITIES, value) };
}

function holder(value: unknown): ClaimHolder {
  const entry = record(value);
  if (entry.kind === "organization") {
    if (entry.organizationId === undefined && entry.name === undefined) return { kind: "organization", organizationId: null, name: null };
    return { kind: "organization", organizationId: uuid(entry.organizationId), name: text(entry.name, MAP_LIMITS.organizationName) };
  }
  if (entry.kind === "faction") return { kind: "faction", factionId: slug(entry.factionId) };
  if (entry.kind === "text") return { kind: "text", text: text(entry.text, MAP_LIMITS.holderText) };
  throw new Error("unknown holder");
}

function ref(value: unknown): MarkerRef | null {
  if (value === null || value === undefined) return null;
  const entry = record(value);
  const kind = oneOf(MARKER_REF_KINDS, entry.kind);
  if (kind === "organization") {
    if (entry.id === undefined && entry.name === undefined) return { kind, id: null, name: null };
    return { kind, id: uuid(entry.id), name: entry.name === undefined ? null : text(entry.name, MAP_LIMITS.organizationName) };
  }
  return { kind, id: slug(entry.id) };
}

function marker(value: unknown): TableMapMarker {
  const entry = record(value);
  const u = finite(entry.u), v = finite(entry.v);
  if (u < 0 || u > 1 || v < 0 || v > 1) throw new Error("bad point");
  return {
    id: uuid(entry.id),
    label: text(entry.label, MAP_LIMITS.label),
    icon: oneOf(MARKER_ICONS, entry.icon),
    colour: colour(entry.colour),
    note: nullableText(entry.note, MAP_LIMITS.markerNote),
    u,
    v,
    placeId: entry.placeId === null || entry.placeId === undefined ? null : place(entry.placeId),
    ref: ref(entry.ref),
    revision: finite(entry.revision),
    ...(entry.ownerId !== undefined ? { ownerId: entry.ownerId === null ? null : uuid(entry.ownerId) } : {}),
    ...visibility(entry.visibility),
  };
}

function claim(value: unknown): TableMapClaim {
  const entry = record(value);
  const cells = entry.crewCells === undefined ? [] : list(entry.crewCells).map(slug);
  return {
    id: uuid(entry.id),
    placeId: place(entry.placeId),
    role: oneOf(CLAIM_ROLES, entry.role),
    colour: colour(entry.colour),
    crewCells: cells,
    revision: finite(entry.revision),
    holder: holder(entry.holder),
    ...visibility(entry.visibility),
  };
}

function note(value: unknown): TableMapNote {
  const entry = record(value);
  return {
    placeId: place(entry.placeId),
    body: text(entry.body, MAP_LIMITS.placeNote),
    revision: finite(entry.revision),
    ...visibility(entry.visibility),
  };
}

/**
 * The parent fields when the server sent them (a server before the tree sends none, one before
 * the marker anchor no `parentMarkerId`). A marker never comes with a place.
 */
function treePlace(entry: Record<string, unknown>): MapTreePlace {
  if (entry.parentMapId === undefined && entry.parentPlaceId === undefined && entry.parentMarkerId === undefined) return {};
  const parentMapId = entry.parentMapId === null || entry.parentMapId === undefined ? null : uuid(entry.parentMapId);
  const parentPlaceId = entry.parentPlaceId === null || entry.parentPlaceId === undefined || parentMapId === null ? null : place(entry.parentPlaceId);
  const marker = entry.parentMarkerId === null || entry.parentMarkerId === undefined || parentMapId === null ? null : uuid(entry.parentMarkerId);
  if (marker !== null && parentPlaceId !== null) throw new Error("two anchors");
  return { parentMapId, parentPlaceId, ...(entry.parentMarkerId !== undefined ? { parentMarkerId: marker } : {}) };
}

function map(value: unknown): TableMapRow {
  const entry = record(value);
  const id = uuid(entry.id);
  if (entry.locked === true) return { id, locked: true, ...treePlace(entry) };
  // An unusable calibration never makes the rest of the map (or table) unavailable.
  const scale = isMapScale(entry.scale) ? entry.scale : undefined;
  // Nor do areas the client cannot read: the whole map shows.
  const areas = parsePlayAreas(entry.areas);
  const origin = oneOf(["system", "extension", "custom", "shared"] as const, entry.origin);
  const owner = entry.sourceOwner === null || entry.sourceOwner === undefined ? null : text(entry.sourceOwner, 100);
  const source = entry.sourceMap === null || entry.sourceMap === undefined ? null : entry.sourceMap;
  if (source !== null && !isMapSourceId(source)) throw new Error("bad source");
  return {
    id,
    locked: false,
    origin,
    ...(scale ? { scale } : {}),
    ...(Object.hasOwn(entry, "view") ? { view: parseStoredView(entry.view) } : {}),
    ...(areas.length ? { areas } : {}),
    ...(isStreetStyle(entry.streetStyle) ? { streetStyle: entry.streetStyle } : {}),
    sourceOwner: owner,
    sourceMap: source,
    title: nullableText(entry.title, MAP_LIMITS.title),
    ...(entry.archivedAt !== undefined ? { archivedAt: nullableText(entry.archivedAt, 64) } : {}),
    sortOrder: finite(entry.sortOrder),
    revision: finite(entry.revision),
    markers: list(entry.markers).map(marker),
    claims: list(entry.claims).map(claim),
    notes: list(entry.notes).map(note),
    ...(origin === "custom" ? { custom: parseCustomMapParts(entry.asset, entry.places, entry.generation) } : {}),
    ...treePlace(entry),
    ...visibility(entry.visibility),
  };
}

/** Narrow `table_maps_view`'s JSON; throws on anything else (the view reads as `invalid`). */
export function parseTableMapsView(raw: unknown): TableMapsView {
  const view = record(raw);
  const viewer = record(view.viewer);
  const organizations = view.organizations === undefined ? [] : list(view.organizations).map((item) => {
    const entry = record(item);
    return { id: uuid(entry.id), name: text(entry.name, MAP_LIMITS.organizationName) };
  });
  const hiddenSources = view.hiddenSources === undefined ? [] : list(view.hiddenSources).map((item) => {
    if (!isMapSourceRef(item) || item.origin === "custom") throw new Error("bad hidden source");
    return { origin: item.origin, owner: item.owner, map: item.map };
  });
  const locations = view.locations === undefined ? [] : list(view.locations).map(parseLocation);
  return { isGm: viewer.isGm === true, maps: list(view.maps).map(map), organizations, hiddenSources, locations };
}
