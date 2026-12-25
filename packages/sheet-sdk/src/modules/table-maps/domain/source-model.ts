/**
 * The shape of a map source, `skald/map-source/v1` (ADR 0023 §地圖來源契約): constants and types
 * the validator (`source.ts`) checks a document against.
 */
import type { MapFrame } from "./coordinates";

export const MAP_SOURCE_FORMAT = "skald/map-source/v1";
/** The locales every label, title and entries file has. */
export const MAP_SOURCE_LOCALES = ["en", "zh-TW"] as const;
export type MapSourceLocale = (typeof MAP_SOURCE_LOCALES)[number];
export const MAP_ASSET_KINDS = ["svg", "raster", "tiles", "vector"] as const;
export type MapAssetKind = (typeof MAP_ASSET_KINDS)[number];
export const MAP_PLACE_SHAPES = ["region", "point", "route"] as const;
export type MapPlaceShape = (typeof MAP_PLACE_SHAPES)[number];
export const MAP_LINK_SUBJECT_KINDS = ["faction", "npc"] as const;

export const MAP_SOURCE_LIMITS = {
  places: 2000,
  kinds: 20,
  layers: 40,
  links: 2000,
  polygonPoints: 500,
  labelLength: 80,
  textLength: 2000,
  noticeLength: 4000,
  rasterSide: 16_384,
  variants: 8,
} as const;

export type LocalizedText = Readonly<Record<MapSourceLocale, string>>;

export const SOURCE_SCALE_UNITS = ["ft", "m", "km", "mi"] as const;
export interface SourceScale {
  readonly unit: (typeof SOURCE_SCALE_UNITS)[number];
  /** Distance across the whole frame, in `unit`. */
  readonly perWidth: number;
  readonly note?: LocalizedText;
}

export interface MapProjection {
  readonly kind: "web-mercator";
  /** Bounds in degrees. Longitudes stay in the source's unwrapped window. */
  readonly west: number;
  readonly east: number;
  readonly north: number;
  readonly south: number;
  readonly radiusKm: number;
}

export type SourceMetric =
  | { readonly scale?: SourceScale; readonly projection?: never }
  | { readonly projection: MapProjection; readonly scale?: never };

export interface RasterSize {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

export interface MapAttribution {
  readonly text: string;
  readonly licence: string;
  readonly notice?: string;
  readonly url?: string;
}

export type MapAsset =
  | { readonly kind: "svg"; readonly name: string; readonly frame: MapFrame }
  | {
    readonly kind: "raster";
    readonly name: string;
    readonly width: number;
    readonly height: number;
    readonly variants?: readonly RasterSize[];
  }
  | {
    readonly kind: "tiles";
    readonly template: string;
    readonly tileSize: number;
    readonly width: number;
    readonly height: number;
    readonly maxZoom: number;
    readonly preview?: RasterSize;
  }
  | VectorAsset;

/**
 * A street map drawn from vector tiles (ADR 0038): a PMTiles archive on an https host, named
 * directly (`url`) or through a small JSON pointer (`pointer`) that names the current archive and
 * its fonts and icons. `width`×`height` is the board the places and overlays use; the source's
 * Web Mercator projection ties it to the tiles. `dataMaxZoom` is the archive's deepest level and
 * `displayMaxZoom` the deepest zoom the viewer may reach (overzoomed past the data).
 */
export interface VectorAsset {
  readonly kind: "vector";
  readonly format: "pmtiles";
  readonly style: "protomaps-v4";
  readonly pointer?: string;
  readonly url?: string;
  readonly width: number;
  readonly height: number;
  readonly dataMaxZoom: number;
  readonly displayMaxZoom: number;
  readonly preview?: RasterSize;
}

export interface MapLayer {
  readonly id: string;
  readonly label: LocalizedText;
  readonly default: boolean;
}

export interface MapPlaceKind {
  readonly id: string;
  readonly shape: MapPlaceShape;
  readonly claimable: boolean;
  readonly label: LocalizedText;
}

export type MapPlaceGeometry =
  | { readonly svg: string }
  | { readonly polygon: readonly (readonly [number, number])[] }
  | { readonly circle: { readonly centre: readonly [number, number]; readonly radius: number } };

export interface MapSourcePlace {
  readonly id: string;
  readonly kind: string;
  readonly anchor: readonly [number, number];
  readonly parent?: string;
  readonly geometry?: MapPlaceGeometry;
}

export type MapHolderCatalogue =
  | { readonly gameData: string }
  | { readonly list: readonly { readonly id: string; readonly name: LocalizedText }[] };

export interface MapLink {
  /** `faction:<id>` or `npc:<id>`. */
  readonly subject: string;
  readonly places: readonly string[];
  readonly role?: string;
}

export type MapHome = readonly [u0: number, v0: number, u1: number, v1: number];

export type MapSource = SourceMetric & {
  readonly format: typeof MAP_SOURCE_FORMAT;
  readonly catalogue?: "world";
  readonly id: string;
  readonly title: LocalizedText;
  readonly attribution: MapAttribution;
  readonly asset: MapAsset;
  readonly home?: MapHome;
  readonly layers: readonly MapLayer[];
  readonly kinds: readonly MapPlaceKind[];
  readonly places: readonly MapSourcePlace[];
  /** Locale → asset name of that locale's entries file; absent for a map without entries. */
  readonly entries?: LocalizedText;
  readonly holders?: { readonly factions?: MapHolderCatalogue };
  readonly links: readonly MapLink[];
};

export const MAP_SOURCE_ISSUE_CODES = [
  "invalid_type",
  "required",
  "unknown_property",
  "unknown_format",
  "invalid_id",
  "invalid_asset_name",
  "unknown_asset_kind",
  "invalid_frame",
  "invalid_place_id",
  "place_kind_mismatch",
  "unknown_kind",
  "unknown_parent",
  "unknown_place",
  "duplicate_id",
  "svg_geometry_on_raster",
  "out_of_range",
  "missing_attribution",
  "invalid_url",
  "invalid_subject",
  "too_many",
  "unsafe_svg",
  "missing_svg_element",
  "frame_mismatch",
  "invalid",
  "projection_mismatch",
] as const;
export type MapSourceIssueCode = (typeof MAP_SOURCE_ISSUE_CODES)[number];

/** One problem, at a JSON Pointer into the checked document. */
export interface MapSourceIssue {
  readonly path: string;
  readonly code: MapSourceIssueCode;
}

export interface MapSourceValidation {
  /** The source when it has no issues; null otherwise. */
  readonly source: MapSource | null;
  readonly issues: readonly MapSourceIssue[];
}
