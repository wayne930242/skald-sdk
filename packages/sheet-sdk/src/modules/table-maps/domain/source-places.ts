/**
 * A validated source and its entries as the map engine shows them: every place with its name (the
 * entry's, else its id), its kind, its anchor in the art's own units, and its shape. A place's
 * entry and its parent and children come from here too.
 */
import { fromNormalized, type FramePoint, type MapFrame } from "./coordinates";
import { entryIndex, type MapEntries, type MapEntry, type UnplacedEntry } from "./entries";
import type { MapPlace } from "./map-source";
import { sourceFrame } from "./source";
import type { MapPlaceGeometry, MapPlaceShape, MapSource, MapSourcePlace } from "./source-model";

export interface ShownPlace extends MapPlace {
  readonly shape: MapPlaceShape;
  readonly parent: string | null;
  /** The SVG element id the place is drawn as, for an SVG source. */
  readonly svgId: string | null;
  /** The polygon or circle a raster source draws the place as, in the art's units. */
  readonly outline: PlaceOutline | null;
}

/** A place's polygon or circle in the art's own units (a circle's radius is a fraction of the frame width). */
export type PlaceOutline =
  | { readonly kind: "polygon"; readonly points: readonly FramePoint[] }
  | { readonly kind: "circle"; readonly centre: FramePoint; readonly radius: number };

export function placeOutline(frame: MapFrame, geometry: MapPlaceGeometry | undefined): PlaceOutline | null {
  if (!geometry) return null;
  const at = ([u, v]: readonly [number, number]) => fromNormalized(frame, { u, v });
  if ("polygon" in geometry) return { kind: "polygon", points: geometry.polygon.map(at) };
  if ("circle" in geometry) return { kind: "circle", centre: at(geometry.circle.centre), radius: geometry.circle.radius * frame[2] };
  return null;
}

export interface ShownSource {
  readonly source: MapSource;
  readonly places: ReadonlyMap<string, ShownPlace>;
  readonly entries: ReadonlyMap<string, MapEntry>;
  readonly unplaced?: ReadonlyMap<string, UnplacedEntry>;
}

/** A reading with a mapped ancestor follows that place. Independent readings have no map position. */
export function visibleReadings(places: ReadonlyMap<string, ShownPlace>, readings?: Iterable<UnplacedEntry>) {
  if (!readings) return {};
  const unplaced = new Map<string, UnplacedEntry>();
  for (const entry of readings) {
    if (places.has(entry.id)) continue;
    if (!entry.parent || places.has(entry.parent) || unplaced.has(entry.parent)) unplaced.set(entry.id, entry);
  }
  return { unplaced };
}

export function showSource(source: MapSource, entries: MapEntries | null): ShownSource {
  const frame = sourceFrame(source);
  const index = entries ? entryIndex(entries) : new Map<string, MapEntry>();
  const shapes = new Map(source.kinds.map((kind) => [kind.id, kind.shape]));
  const places = new Map<string, ShownPlace>();
  for (const place of source.places) {
    places.set(place.id, {
      id: place.id,
      kind: place.kind,
      name: index.get(place.id)?.name ?? place.id,
      anchor: fromNormalized(frame, { u: place.anchor[0], v: place.anchor[1] }),
      shape: shapes.get(place.kind) ?? "point",
      parent: place.parent ?? null,
      svgId: svgId(place),
      outline: placeOutline(frame, place.geometry),
    });
  }
  return { source, places, entries: index, ...visibleReadings(places, entries?.unplaced) };
}

function svgId(place: MapSourcePlace): string | null {
  return place.geometry && "svg" in place.geometry ? place.geometry.svg : null;
}

/** The places whose parent is `id`, in source order. */
export function childrenOf(shown: ShownSource, id: string): ShownPlace[] {
  return [...shown.places.values()].filter((place) => place.parent === id);
}
