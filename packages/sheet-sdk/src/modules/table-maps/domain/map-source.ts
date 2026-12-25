import type { BoardPoint, Rect } from "./map-camera";
import type { MapProjection, VectorAsset } from "./source-model";
import type { TilePyramid } from "./tile-pyramid";
import type { PlaceOutline } from "./source-places";

export interface MapPlace {
  id: string;
  kind: string;
  name: string;
  anchor: BoardPoint;
  /** How an image source draws the place; a dot at the anchor without one. */
  outline?: PlaceOutline | null;
}

export interface TileArt {
  readonly kind: "tiles";
  readonly pyramid: TilePyramid;
  readonly preview: string | null;
  readonly home: Rect | null;
  urlFor(name: string): string | null;
}

/**
 * A vector street map (ADR 0038): drawn by the lazy vector layer under the SVG, from the archive
 * its asset names, placed by the source's projection. `preview` is the small picture of the whole
 * map (the overview, exports); `home` like a tiled map's.
 */
export interface VectorArt {
  readonly kind: "vector";
  readonly asset: VectorAsset;
  readonly projection: MapProjection;
  readonly preview: string | null;
  readonly home: Rect | null;
  /** Where the corner credit links (the source's attribution URL, OpenStreetMap's copyright page). */
  readonly attributionUrl: string | null;
}

/** Sources authorize, load and sanitize their own artwork. SVG targets use data-map-target=place id. */
export interface TableMapSource<Entry> {
  bounds: Rect;
  /**
   * A world map's play area in the art's units (ADR 0034 §遊戲範圍), inside `bounds`: the viewport
   * draws, pans and fits only this part. `places` should hold only the places it shows.
   */
  area?: Rect | null;
  art: { kind: "svg"; element: SVGSVGElement } | { kind: "image"; url: string } | TileArt | VectorArt;
  places: ReadonlyMap<string, MapPlace>;
  getEntry(id: string): Entry | undefined;
}

/**
 * A place drawn by the art, a marker, a node a layer provider drew (its feature id), or a
 * character's location (its character id, ADR 0029).
 */
export interface MapSelection { readonly kind: "target" | "marker" | "feature" | "location" | "journey"; readonly id: string }
export interface MapLabels {
  mapLabel: string; gestures: string; zoomIn: string; zoomOut: string; fitView: string;
  /** The fit button's name on a map with a play area (it shows the area, not the whole map). */
  fitArea?: string;
  overview: string; hideOverview: string; showOverview: string;
  /** The overview's name on a map with a play area (it shows the area, not the whole map). */
  overviewArea?: string;
}
