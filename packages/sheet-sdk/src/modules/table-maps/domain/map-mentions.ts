import type { OpenTableMap, TableMapMarker, TableMapsView } from "./view";

/**
 * What a note's mention names on the table's maps (ADR 0033 `@`): a place on a map, a marker, the
 * whole map, or a point on it in the map's unit frame. Notebooks keeps its own copy
 * of this shape; Table Session passes one for the other.
 */
export type MapMentionTarget =
  | { readonly kind: "place"; readonly mapId: string; readonly placeId: string }
  | { readonly kind: "marker"; readonly mapId: string; readonly markerId: string }
  | { readonly kind: "map"; readonly mapId: string }
  | { readonly kind: "point"; readonly mapId: string; readonly u: number; readonly v: number };

/** A note's request to open a map on a whole map, a marker or a point (a place goes as `TableMapTarget`). */
export type MapMentionFocus = Extract<MapMentionTarget, { kind: "map" | "marker" | "point" }>;

/**
 * Whether this viewer sees the mentioned target in their projection, and its current name when
 * the view carries one (a custom map's title or place, a marker's label); a source map's place is
 * named by its source, which the view does not carry, so `name` is null there. Null when the
 * viewer does not see the target: a map they are not sent, a locked or archived one, a marker or
 * a drawn place that is gone or hidden from them.
 */
export function shownMention(view: TableMapsView, target: MapMentionTarget): { readonly name: string | null } | null {
  const map = view.maps.find((row) => row.id === target.mapId);
  if (!map || map.locked || map.archivedAt) return null;
  // A point is named by its map; the chip adds the coordinates.
  if (target.kind === "map" || target.kind === "point") return { name: map.title };
  if (target.kind === "marker") {
    const marker = map.markers.find((item) => item.id === target.markerId);
    return marker ? { name: marker.label } : null;
  }
  if (!map.custom) return { name: null };
  const place = map.custom.places.find((item) => item.placeId === target.placeId);
  return place ? { name: place.name } : null;
}

/**
 * Do players (anyone but a GM runner) see this map, a place on it, or `marker` on it? A public map
 * that is not archived, and a marker they are sent: not GM-only, not naming a faction hidden at the
 * table. The same rule as the database's document_mentions__player_visible, which refuses a
 * handout naming anything else; a GM's 寫成筆記 on anything else goes to the GM handbook only.
 * A player's own view has no visibility fields and only what they are sent, so it says yes.
 */
export function playersSeeMentioned(
  map: Pick<OpenTableMap, "visibility" | "archivedAt">,
  marker: Pick<TableMapMarker, "visibility" | "ref"> | null,
  isHiddenFaction: (factionId: string) => boolean,
): boolean {
  if (map.visibility === "gm" || map.archivedAt) return false;
  if (!marker) return true;
  return marker.visibility !== "gm" && !(marker.ref?.kind === "faction" && isHiddenFaction(marker.ref.id));
}
