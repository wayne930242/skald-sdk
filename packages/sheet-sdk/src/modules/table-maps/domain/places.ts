/**
 * Places of a map source (ADR 0023 §地圖來源契約): the clickable things on a map, each with an id
 * of three segments `<namespace>.<kind>.<slug>` (≤ 80 characters) whose middle segment is the
 * place's kind. The database checks this grammar only; whether a place exists is the source's
 * business, and a table's data for a place the source no longer has is kept and skipped.
 */
import { ID_SEGMENT } from "./source-ref";

export const PLACE_ID_MAX = 80;
const PLACE_ID = new RegExp(`^(${ID_SEGMENT})\\.(${ID_SEGMENT})\\.(${ID_SEGMENT})$`);

export interface PlaceIdParts {
  readonly namespace: string;
  readonly kind: string;
  readonly slug: string;
}

export function isPlaceId(value: unknown): value is string {
  return typeof value === "string" && value.length <= PLACE_ID_MAX && PLACE_ID.test(value);
}

/** The three segments of a place id, or null when it is no place id. */
export function placeIdParts(value: unknown): PlaceIdParts | null {
  if (!isPlaceId(value)) return null;
  const [, namespace, kind, slug] = PLACE_ID.exec(value)!;
  return { namespace, kind, slug };
}

interface PlaceLike {
  readonly id: string;
  readonly parent?: string;
}

/** Places by id. */
export function placeIndex<Place extends PlaceLike>(places: readonly Place[]): ReadonlyMap<string, Place> {
  return new Map(places.map((place) => [place.id, place]));
}

/** The places whose `parent` is `id` (the landmarks of a district), in source order. */
export function childPlaces<Place extends PlaceLike>(places: readonly Place[], id: string): Place[] {
  return places.filter((place) => place.parent === id);
}
