/**
 * Where the table's characters are on its map tree, and the players' own markers (ADR 0029
 * §角色所在地, §玩家標記). The server decides what a viewer sees: a location reaches a viewer only
 * when they read the character and see its map open, so a player is never told of a location on a
 * map hidden from them, not even their own character's. The rules
 * here only decide what the 地圖 tab shows from that.
 */
import { isPlaceId } from "./places";
import type { OpenTableMap, TableMapMarker, TableMapRow } from "./view";

/** Each player places at most this many markers on one map (decision 8). */
export const OWN_MARKER_LIMIT = 20;

/** One character's place on the tree: a map, an optional place on it, an optional point (0..1). */
export interface CharacterLocation {
  readonly characterId: string;
  readonly mapId: string;
  readonly placeId: string | null;
  readonly u: number | null;
  readonly v: number | null;
  readonly revision: number;
}

/**
 * A character of the table as the session knows it (Table Maps imports no character module): its
 * copy's id, name, picture and owner. The session lists them in party order.
 */
export interface MapCharacter {
  readonly id: string;
  readonly name: string;
  readonly avatarUrl?: string | null;
  readonly ownerId: string | null;
}

/** The table's members by user id: whose marker a marker is. */
export type MemberNames = ReadonlyMap<string, string>;

/**
 * What the session tells the 地圖 tab about the table's people (host props): the characters in
 * party order, the members' display names, and whether the viewer is an approved player (who
 * places their own markers and moves their own characters; spectators only look, Q2).
 */
export interface MapParty {
  readonly characters: readonly MapCharacter[];
  readonly members: MemberNames;
  readonly isPlayer: boolean;
}

export const NO_PARTY: MapParty = { characters: [], members: new Map(), isPlayer: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function unit(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number) || number < 0 || number > 1) throw new Error("bad point");
  return number;
}

/** Narrow one entry of the view's `locations`; throws on anything else. */
export function parseLocation(value: unknown): CharacterLocation {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("not an object");
  const entry = value as Record<string, unknown>;
  if (typeof entry.characterId !== "string" || !UUID.test(entry.characterId)) throw new Error("bad character");
  if (typeof entry.mapId !== "string" || !UUID.test(entry.mapId)) throw new Error("bad map");
  const placeId = entry.placeId === null || entry.placeId === undefined ? null : entry.placeId;
  if (placeId !== null && !isPlaceId(placeId)) throw new Error("bad place");
  const u = unit(entry.u), v = unit(entry.v);
  if ((u === null) !== (v === null)) throw new Error("half a point");
  const revision = Number(entry.revision);
  if (!Number.isInteger(revision) || revision < 1) throw new Error("bad revision");
  return { characterId: entry.characterId, mapId: entry.mapId, placeId, u, v, revision };
}

/** The viewer's own characters, in party order. */
export function ownCharacters(characters: readonly MapCharacter[], userId: string): MapCharacter[] {
  return characters.filter((character) => character.ownerId === userId);
}

/**
 * The characters this viewer may move: every one for a GM runner, their own for an approved
 * player, none for anyone else (spectators only look).
 */
export function movableCharacters(party: MapParty, userId: string, isGm: boolean): MapCharacter[] {
  if (isGm) return [...party.characters];
  return party.isPlayer ? ownCharacters(party.characters, userId) : [];
}

/**
 * Where the 地圖 tab opens (decision 3): `?map=` wins; else the location of the viewer's own
 * character first in party order that has one the viewer sees; else null (the tab's default).
 */
export function openingLocation(
  locations: readonly CharacterLocation[], characters: readonly MapCharacter[], userId: string, linkedMapId: string | null,
): CharacterLocation | null {
  if (linkedMapId) return null;
  for (const character of ownCharacters(characters, userId)) {
    const location = locations.find((entry) => entry.characterId === character.id);
    if (location) return location;
  }
  return null;
}

/** The locations on one map. */
export function locationsOn(locations: readonly CharacterLocation[], mapId: string): CharacterLocation[] {
  return locations.filter((location) => location.mapId === mapId);
}

/**
 * A GM runner's note on a location players cannot see (Q1): its map is GM-only or archived, so no
 * player, not even the character's own, is told of it.
 */
export function hiddenFromPlayers(location: CharacterLocation, rows: readonly TableMapRow[]): boolean {
  const map = rows.find((row) => row.id === location.mapId);
  return !map || map.locked || map.visibility === "gm" || !!map.archivedAt;
}

/** The viewer's own markers on a map, and how many more they may place. */
export function ownMarkers(map: OpenTableMap | null, userId: string): { readonly mine: readonly TableMapMarker[]; readonly room: number } {
  const mine = (map?.markers ?? []).filter((marker) => marker.ownerId === userId);
  return { mine, room: Math.max(0, OWN_MARKER_LIMIT - mine.length) };
}

/** Who placed a marker, for its label: null for the table's own markers. */
export function markerOwnerName(marker: TableMapMarker, members: MemberNames): string | null {
  if (!marker.ownerId) return null;
  return members.get(marker.ownerId) ?? null;
}
