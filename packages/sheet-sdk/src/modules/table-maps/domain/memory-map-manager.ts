import { SHARED_MAP_OWNER } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import { SCALE_LOCKED, type TableMapCommand, type TableMapsResult } from "./commands";
import type { SourceMetric } from './source-model';
import { isViewFrame } from "./map-view";
import { isStreetStyle } from "./vector-layers";
import { areaName, parsePlayAreas } from "./play-area";
import { memoryFollower } from "./memory-map-follower";
import { applyMemoryScale } from './memory-map-scale';
import { anchorFields, buildForest, checkParent, childrenOf, flattenForest, hiddenWith, liftedChildren, restoredPlace, type MapAnchor } from "./map-tree";
import { OWN_MARKER_LIMIT, type CharacterLocation } from "./locations";
import type { TableMapsTransport } from "./transport";
import { isMapUuid, MAP_LIMITS, type OpenTableMap, type TableMapMarker, type TableMapRow } from "./view";

function commandKey(command: TableMapCommand): string {
  return JSON.stringify(command, (_key, value: unknown) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value);
}

type Row = OpenTableMap;
type MapPort = Pick<TableMapsTransport, "execute" | "view">;
type Fail = (code: "invalid" | "not_found" | "conflict", detail: string) => TableMapsResult<never>;

const parentOf = (row: TableMapRow) => row.parentMapId ?? null;

/** After the siblings under `parentId`. */
const nextPlace = (rows: readonly Row[], parentId: string | null, except: string) =>
  Math.max(-1, ...rows.filter((row) => parentOf(row) === parentId && row.id !== except).map((row) => row.sortOrder)) + 1;

type AnchorFields = ReturnType<typeof anchorFields>;

/** `rows` with `id` placed under `parentId` at a place, a marker or neither (the end of its new siblings when it changes parent). */
function placeUnder(rows: Row[], id: string, parentMapId: string | null, anchor: AnchorFields, bump: boolean): Row[] {
  return rows.map((row) => row.id !== id ? row : {
    ...row, parentMapId, ...anchor,
    sortOrder: parentOf(row) === parentMapId ? row.sortOrder : nextPlace(rows, parentMapId, id),
    revision: bump ? row.revision + 1 : row.revision,
  });
}

/** The tree's moves around a command (the server's pre-steps), or a refusal. */
function treeStep(rows: Row[], command: TableMapCommand, map: Row, fail: Fail): Row[] | TableMapsResult<never> {
  if (command.kind === "map.remove" || command.kind === "map.archive") {
    if (command.kind === "map.archive" && map.archivedAt) return rows;
    let next = rows;
    for (const child of liftedChildren(rows, map.id, command.kind === "map.archive")) next = placeUnder(next, child.id, child.parentMapId, anchorFields(null), true);
    return next;
  }
  if (command.kind === "map.restore") {
    const place = restoredPlace(rows, map.id);
    const { parentMapId, ...anchor } = place;
    return map.archivedAt ? placeUnder(rows, map.id, parentMapId, anchor, false) : rows;
  }
  if (command.kind === "map.update" && !map.archivedAt) {
    if (command.visibility === "public" && map.visibility === "gm") {
      const parent = rows.find((row) => row.id === parentOf(map));
      if (parent?.visibility === "gm") return fail("conflict", "parent_hidden");
    }
    const hidden = command.visibility === "gm" ? new Set(hiddenWith(rows, map.id).map((row) => row.id)) : new Set<string>();
    return rows.map((row) => hidden.has(row.id) ? { ...row, visibility: "gm" as const, revision: row.revision + 1 } : row);
  }
  return rows;
}

/** `rows` with `id` at `position` among its siblings, renumbered gapless. */
function reorder(rows: Row[], id: string, position: number): Row[] {
  const map = rows.find((row) => row.id === id)!;
  const siblings = childrenOf(rows, parentOf(map)).filter((row) => row.id !== id);
  siblings.splice(Math.min(position, siblings.length), 0, map);
  const at = new Map(siblings.map((row, index) => [row.id, index]));
  return rows.map((row) => at.has(row.id) ? { ...row, sortOrder: at.get(row.id)! } : row);
}

/**
 * Locations on a map that goes away or into the archive: to its parent's landmark, or gone at the
 * top level. A map on a marker sends them to the marker's point, without a point when players are
 * not sent that marker: the character is then on the parent map only.
 */
function liftLocations(locations: CharacterLocation[], map: Row, rows: readonly Row[]): CharacterLocation[] {
  const marker = map.parentMarkerId ? rows.find((row) => row.id === map.parentMapId)?.markers.find((item) => item.id === map.parentMarkerId) : undefined;
  const point = marker && marker.visibility !== "gm" ? { u: marker.u, v: marker.v } : { u: null, v: null };
  return locations.flatMap((location) => location.mapId !== map.id ? [location] : map.parentMapId
    ? [{ ...location, mapId: map.parentMapId, placeId: map.parentPlaceId ?? null, ...point, revision: location.revision + 1 }] : []);
}

/** The local player who owns the markers placed with `marker.*_own` (the SDK previewer has one viewer). */
export const MEMORY_PLAYER_ID = "00000000-0000-4000-8000-000000000001";

/**
 * The SDK's local GM command/read transport for the manager, the characters' locations and the
 * player's own markers (ADR 0029). No database, storage or host imports.
 */
export function createMemoryMapManager(
  initial: Readonly<Record<string, readonly TableMapRow[]>> = {},
  sourceFor: (map: OpenTableMap) => SourceMetric | null = () => null,
): MapPort & { asFollower(port: MapPort): MapPort } {
  const locked = new Map(Object.entries(initial).map(([table, maps]) => [table, maps.filter((map) => map.locked)]));
  const tables = new Map<string, Row[]>(Object.entries(initial).map(([table, maps]) => [table, maps.filter((map) => !map.locked).map((map): Row => ({
    ...map, parentMapId: map.parentMapId ?? null, parentPlaceId: map.parentPlaceId ?? null, parentMarkerId: map.parentMarkerId ?? null,
  }))]));
  const receipts = new Map<string, { hash: string; value: Record<string, unknown> }>();
  const locationsOf = new Map<string, CharacterLocation[]>();
  const fail: Fail = (code, detail) => ({ ok: false, code, detail });
  let lastBroadcastMs = 0;
  return {
    asFollower: (port) => memoryFollower(port, (table) => tables.get(table) ?? []),
    async view(tableId) {
      const rows: readonly TableMapRow[] = [...tables.get(tableId) ?? [], ...locked.get(tableId) ?? []];
      // Depth first, each sortOrder gapless among its siblings (the server's projection).
      const position = new Map(rows.map((row) => [row.id, childrenOf(rows, parentOf(row)).indexOf(row)]));
      return { ok: true, value: { viewer: { isGm: true }, organizations: [], locations: locationsOf.get(tableId) ?? [], maps: flattenForest(buildForest(rows)).map(({ row }) => {
        if (row.locked) return { id: row.id, locked: true, parentMapId: row.parentMapId, parentPlaceId: row.parentPlaceId, parentMarkerId: row.parentMarkerId };
        const { custom, ...map } = row;
        return { ...map, sortOrder: position.get(map.id), ...(custom ? { asset: custom.asset, places: custom.places, generation: custom.generation && { ...custom.generation,
          recipe: custom.generation.recipe?.replayable ? custom.generation.recipe.recipe : custom.generation.recipe?.stored,
        } } : {}) };
      }) } };
    },
    async execute(tableId, operationId, command: TableMapCommand) {
      const rowsBefore = tables.get(tableId) ?? [];
      let viewIndex = -1;
      if (command.kind === "map.set_view" || command.kind === "map.set_areas") {
        const field = command.kind === "map.set_view" ? "view" : "areas";
        const styled = command.kind === "map.set_areas" && Object.hasOwn(command, "streetStyle");
        if (Object.keys(command).length !== (styled ? 4 : 3) || !["mapId", field].every((k) => Object.hasOwn(command, k))) return fail("invalid", "command");
        if (!isMapUuid(command.mapId)) return fail("invalid", "mapId");
        if (locked.get(tableId)?.some((row) => row.id === command.mapId)) return { ok: false, code: "forbidden", detail: "extension" };
        viewIndex = rowsBefore.findIndex((row) => row.id === command.mapId);
        if (viewIndex < 0) return fail("not_found", "map");
      }
      const key = JSON.stringify([tableId, operationId]);
      const hash = commandKey(command);
      const replay = receipts.get(key);
      if (replay) return replay.hash === hash ? { ok: true, value: replay.value } : fail("conflict", "operation");
      let rows = [...rowsBefore];
      let locations = [...locationsOf.get(tableId) ?? []];
      let value: Record<string, unknown>;
      if (command.kind === "map.set_view") {
        const { view: _previous, ...map } = rows[viewIndex];
        if (map.archivedAt) return fail("conflict", "archived");
        if (command.view !== null && map.visibility === "gm") return fail("conflict", "hidden");
        if (command.view !== null && !isViewFrame(command.view)) return fail("invalid", "view");
        let setAt: string | null = null;
        if (command.view) {
          // The SDK clock has milliseconds, not PostgreSQL's microseconds. Keep consecutive photos ordered.
          lastBroadcastMs = Math.max(Date.now(), lastBroadcastMs + 1);
          setAt = new Date(lastBroadcastMs).toISOString();
          rows[viewIndex] = { ...map, view: { ...command.view, setAt } };
        } else rows[viewIndex] = map;
        value = { kind: command.kind, mapId: map.id, setAt };
      } else if (command.kind === "map.set_areas") {
        // Like the database: any map the caller reads, not archived; names trimmed; [] is the whole map; no revision bump.
        const { areas: _previous, ...map } = rows[viewIndex];
        if (map.archivedAt) return fail("conflict", "archived");
        const sent = Array.isArray(command.areas) ? command.areas.map((area) => area && typeof area === "object" && typeof area.name === "string"
          ? { ...area, name: areaName(area.name) } : area) : null;
        const areas = sent ? parsePlayAreas(sent) : [];
        if (!sent || areas.length !== sent.length) return fail("invalid", "areas");
        if (Object.hasOwn(command, "streetStyle") && (!isStreetStyle(command.streetStyle) || map.origin !== "shared" ||
          map.sourceOwner !== "skald" || map.sourceMap !== "osm.world")) return fail("invalid", "streetStyle");
        const style = command.streetStyle ? { streetStyle: command.streetStyle } : {};
        rows[viewIndex] = { ...map, ...style, ...(areas.length ? { areas } : {}) };
        value = { kind: command.kind, mapId: map.id, areas, ...style };
      } else if (command.kind === "location.set" || command.kind === "location.clear") {
        const current = locations.find((location) => location.characterId === command.characterId);
        if (command.kind === "location.clear") {
          if (!current) return fail("not_found", "location");
          locations = locations.filter((location) => location !== current);
          value = { kind: command.kind, characterId: command.characterId };
        } else {
          const map = rows.find((row) => row.id === command.mapId);
          if (!map) return fail("not_found", "map");
          if (map.archivedAt) return fail("conflict", "archived");
          if ((command.u === null) !== (command.v === null)) return fail("invalid", command.u === null ? "u" : "v");
          if (command.placeId !== null && map.custom && !map.custom.places.some((place) => place.placeId === command.placeId)) return fail("not_found", "place");
          if ((current?.revision ?? null) !== command.expectedRevision) return fail("conflict", "revision");
          const next: CharacterLocation = { characterId: command.characterId, mapId: map.id, placeId: command.placeId, u: command.u, v: command.v,
            revision: (current?.revision ?? 0) + 1 };
          locations = [...locations.filter((location) => location !== current), next];
          value = { kind: command.kind, characterId: command.characterId, revision: next.revision };
        }
      } else if (command.kind === "marker.place_own" || command.kind === "marker.update_own" || command.kind === "marker.remove_own") {
        const mapId = command.kind === "marker.place_own" ? command.mapId
          : rows.find((row) => row.markers.some((marker) => marker.id === command.markerId))?.id;
        const index = rows.findIndex((row) => row.id === mapId);
        if (index < 0) return fail("not_found", command.kind === "marker.place_own" ? "map" : "marker");
        const map = rows[index];
        if (map.archivedAt) return fail("conflict", "archived");
        const own = (marker: TableMapMarker) => marker.ownerId === MEMORY_PLAYER_ID;
        let markers: TableMapMarker[];
        if (command.kind === "marker.place_own") {
          if (map.markers.filter(own).length >= OWN_MARKER_LIMIT) return fail("conflict", "own_marker_limit");
          if (map.markers.length >= MAP_LIMITS.markersPerMap) return fail("conflict", "marker_limit");
          const { kind: _kind, mapId: _map, ...fields } = command;
          const marker: TableMapMarker = { id: crypto.randomUUID(), ...fields, colour: null, placeId: null, ref: null, revision: 1,
            ownerId: MEMORY_PLAYER_ID, visibility: "public" };
          markers = [...map.markers, marker];
          value = { kind: command.kind, markerId: marker.id, revision: 1 };
        } else {
          const marker = map.markers.find((item) => item.id === command.markerId)!;
          if (!own(marker)) return fail("not_found", "marker");
          if (command.kind === "marker.remove_own") {
            markers = map.markers.filter((item) => item !== marker);
            value = { kind: command.kind, markerId: marker.id };
          } else {
            if (marker.revision !== command.expectedRevision) return fail("conflict", "revision");
            const { kind: _kind, markerId: _id, expectedRevision: _revision, ...fields } = command;
            markers = map.markers.map((item) => item === marker ? { ...item, ...fields, revision: item.revision + 1 } : item);
            value = { kind: command.kind, markerId: marker.id, revision: marker.revision + 1 };
          }
        }
        rows[index] = { ...map, markers };
      } else if (command.kind === "map.ensure") {
        // Like `map.ensure`: a shared source, any table's, is owned by Skald alone.
        if (command.origin === "shared" && command.owner !== SHARED_MAP_OWNER) return fail("invalid", "owner");
        const existing = rows.find((m) => m.origin === command.origin && m.sourceOwner === command.owner && m.sourceMap === command.map);
        const map: OpenTableMap = existing ?? { id: crypto.randomUUID(), locked: false, origin: command.origin, sourceMap: command.map, sourceOwner: command.owner,
          title: null, revision: 1, visibility: "public", archivedAt: null, markers: [], claims: [], notes: [], sortOrder: nextPlace(rows, null, ""),
          parentMapId: null, parentPlaceId: null, parentMarkerId: null };
        if (!existing) rows.push(map);
        value = { kind: command.kind, mapId: map.id, revision: map.revision, created: !existing };
      } else {
        if (command.kind !== "map.archive" && command.kind !== "map.restore" && command.kind !== "map.remove" && command.kind !== "map.update"
          && command.kind !== 'map.set_scale' && command.kind !== "map.set_parent") return fail("invalid", "kind");
        const map = rows.find((row) => row.id === command.mapId);
        if (!map) return fail("not_found", "map");
        value = { kind: command.kind, mapId: map.id };
        if (command.kind !== "map.remove") {
          if (map.revision !== command.expectedRevision) return fail("conflict", "revision");
          const restoring = command.kind === "map.restore";
          if (Boolean(map.archivedAt) !== restoring) return fail("conflict", "archived");
        }
        if (command.kind === "map.set_parent") {
          if (command.parentMapId === null && command.parentPlaceId !== null) return fail("invalid", "parentPlaceId");
          const markerId = command.parentMarkerId ?? null;
          if (markerId !== null && (command.parentMapId === null || command.parentPlaceId !== null || !isMapUuid(markerId))) return fail("invalid", "parentMarkerId");
          const parent = rows.find((row) => row.id === command.parentMapId);
          // Only one of the table's markers on the new parent.
          if (markerId !== null && parent) {
            const marker = parent.markers.find((item) => item.id === markerId);
            if (!marker) return fail("not_found", "parent");
            if (marker.ownerId) return fail("conflict", "own_marker");
          }
          const anchor: MapAnchor | null = markerId !== null ? { kind: "marker", id: markerId }
            : command.parentPlaceId !== null ? { kind: "place", id: command.parentPlaceId } : null;
          const refusal = checkParent(rows, map.id, command.parentMapId, anchor);
          if (refusal) return refusal === "parent" ? fail("not_found", "parent") : fail("conflict", refusal);
          // A custom parent's landmarks are its drawn places (a System map's live in its source).
          if (command.parentPlaceId !== null && parent?.custom && !parent.custom.places.some((place) => place.placeId === command.parentPlaceId)) {
            return fail("not_found", "parent");
          }
          rows = placeUnder(rows, map.id, command.parentMapId, anchorFields(anchor), true);
          value.revision = map.revision + 1;
        } else {
          if (command.kind === "map.remove" || (command.kind === "map.archive" && !map.archivedAt)) locations = liftLocations(locations, map, rows);
          const stepped = treeStep(rows, command, map, fail);
          if (!Array.isArray(stepped)) return stepped;
          rows = stepped;
          const index = rows.findIndex((row) => row.id === map.id);
          const current = rows[index];
          const revision = current.revision + 1;
          if (command.kind === "map.remove") rows.splice(index, 1);
          else if (command.kind === 'map.set_scale') {
            const result = applyMemoryScale(current, command, sourceFor(current));
            if (!result.ok) return result.code === SCALE_LOCKED ? fail('conflict', result.code) : result;
            rows[index] = result.value;
          } else if (command.kind === "map.update") {
            if (!Number.isInteger(command.sortOrder) || command.sortOrder < 0 || command.sortOrder > 10000) return fail("invalid", "sortOrder");
            if ((!command.title && current.origin === "custom") || (command.title !== null && (!command.title.trim() || [...command.title].length > MAP_LIMITS.title))) return fail("invalid", "title");
            rows[index] = { ...current, title: command.title, visibility: command.visibility, revision };
            rows = reorder(rows, current.id, command.sortOrder);
          } else rows[index] = { ...current, archivedAt: command.kind === "map.archive" ? new Date().toISOString() : null, revision };
          if (command.kind !== "map.remove") value.revision = revision;
        }
      }
      tables.set(tableId, rows);
      locationsOf.set(tableId, locations);
      receipts.set(key, { hash, value });
      return { ok: true, value };
    },
  };
}
