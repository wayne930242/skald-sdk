/**
 * A GM's uploaded map (ADR 0023 §自訂地圖): a raster image of the table's own
 * (PNG, JPEG or WebP; at most 10 MB and 8192 px a side) with places the GM drew on it, polygons or
 * circles normalized to the image. Unlike a System's or an extension's source there is no source
 * document: the image and the places are table data, read with the table's view, and the map
 * source the engine shows is assembled from them here. Coordinates follow `coordinates.ts`; a
 * circle's radius is a fraction of the image width.
 */
import { COORDINATE_PLACES, roundCoordinate, isUnitCoordinate, type FramePoint, type MapFrame } from "./coordinates";
import { parseGenerationRecipe, type GenerationRecipe } from "./generation-recipe";
import { thumbPathOf } from "./map-image";
import { isPlaceId } from "./places";
import type { MapEntries } from "./entries";
import { MAP_SOURCE_FORMAT, type LocalizedText, type MapSource } from "./source-model";

/**
 * The server's hard bounds: any image row, an uploaded PNG or JPEG of before included.
 * A new upload is smaller still (`MAP_IMAGE_POLICY`); maps have no count cap.
 */
export const CUSTOM_MAP_LIMITS = {
  bytes: 10 * 1024 * 1024,
  side: 8192,
  placesPerMap: 200,
  polygonPoints: 200,
  maxRadius: 0.5,
  placeName: 60,
} as const;

/** The private Storage bucket of the images, `{table}/{asset}.{ext}` (infrastructure names it literally). */
export const CUSTOM_MAP_BUCKET = "table-map-assets";

/** The rights declaration an upload carries, recorded with the image (as ADR 0019's system-pack-rights-v1). */
export const CUSTOM_MAP_RIGHTS_VERSION = "table-map-rights-v1";

export const CUSTOM_MAP_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export type CustomMapMime = (typeof CUSTOM_MAP_MIMES)[number];
export const CUSTOM_MAP_EXTENSION: Readonly<Record<CustomMapMime, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export const CUSTOM_PLACE_KINDS = ["region", "landmark"] as const;
export type CustomPlaceKind = (typeof CUSTOM_PLACE_KINDS)[number];

/** The source id every custom map shows under (its ref's owner is the image id). */
export const CUSTOM_MAP_SOURCE_ID = "custom.map";

export type CustomGeometry =
  | { readonly polygon: readonly (readonly [number, number])[] }
  | { readonly circle: { readonly centre: readonly [number, number]; readonly radius: number } };

export interface CustomMapAsset {
  readonly id: string;
  /** `{table}/{asset}.{png|jpg|webp}` in the private bucket. */
  readonly path: string;
  readonly mime: CustomMapMime;
  readonly width: number;
  readonly height: number;
  /** `{table}/{asset}.thumb.webp`, when the upload brought a thumbnail. */
  readonly thumbPath?: string;
}

export interface CustomPlace {
  readonly placeId: string;
  readonly kind: CustomPlaceKind;
  readonly name: string;
  readonly geometry: CustomGeometry;
  readonly revision: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PATH = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\.(png|jpg|webp)$/;
const CUSTOM_PLACE = /^custom\.(region|landmark)\.[0-9a-f]{8}$/;

export function isCustomPlaceId(value: unknown): value is string {
  return isPlaceId(value) && CUSTOM_PLACE.test(value);
}

function isPoint(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(isUnitCoordinate);
}

const roundPoint = (point: readonly [number, number]): [number, number] => [roundCoordinate(point[0]), roundCoordinate(point[1])];

/**
 * A geometry as the server stores it (every number rounded to COORDINATE_PLACES, 9), or null when the server
 * would refuse it: a polygon of 3..200 points inside the image with at least 3 distinct, or a
 * circle inside the image's width range with 0 < radius <= 0.5. Same rule as the database (nine decimal places).
 */
export function cleanGeometry(raw: unknown): CustomGeometry | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw) || Object.keys(raw).length !== 1) return null;
  const value = raw as Record<string, unknown>;
  if ("polygon" in value) {
    const points = value.polygon;
    if (!Array.isArray(points) || points.length < 3 || points.length > CUSTOM_MAP_LIMITS.polygonPoints) return null;
    if (!points.every(isPoint)) return null;
    const rounded = points.map(roundPoint);
    if (new Set(rounded.map((point) => point.join(","))).size < 3) return null;
    return { polygon: rounded };
  }
  if ("circle" in value) {
    const circle = value.circle;
    if (typeof circle !== "object" || circle === null || Array.isArray(circle)) return null;
    const { centre, radius, ...rest } = circle as Record<string, unknown>;
    if (Object.keys(rest).length > 0 || !isPoint(centre) || typeof radius !== "number" || !Number.isFinite(radius)) return null;
    const r = roundCoordinate(radius);
    if (r <= 0 || r > CUSTOM_MAP_LIMITS.maxRadius) return null;
    return { circle: { centre: roundPoint(centre), radius: r } };
  }
  return null;
}

/** Where a place's label and "place here" go: a polygon's centroid (its vertices' mean if flat), a circle's centre. */
export function geometryAnchor(geometry: CustomGeometry): [number, number] {
  if ("circle" in geometry) return [geometry.circle.centre[0], geometry.circle.centre[1]];
  const points = geometry.polygon;
  let area = 0, cx = 0, cy = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x0, y0] = points[index];
    const [x1, y1] = points[(index + 1) % points.length];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-12) {
    const mean = (axis: 0 | 1) => points.reduce((sum, point) => sum + point[axis], 0) / points.length;
    return [roundCoordinate(mean(0)), roundCoordinate(mean(1))];
  }
  const clamp = (value: number) => Math.min(1, Math.max(0, roundCoordinate(value)));
  return [clamp(cx / (3 * area)), clamp(cy / (3 * area))];
}

function parseAsset(value: unknown): CustomMapAsset {
  if (typeof value !== "object" || value === null) throw new Error("bad asset");
  const entry = value as Record<string, unknown>;
  const path = typeof entry.path === "string" ? PATH.exec(entry.path) : null;
  const mime = entry.mime;
  if (typeof entry.id !== "string" || !UUID.test(entry.id) || !path || path[2] !== entry.id) throw new Error("bad asset");
  if (!(CUSTOM_MAP_MIMES as readonly unknown[]).includes(mime) || CUSTOM_MAP_EXTENSION[mime as CustomMapMime] !== path[3]) {
    throw new Error("bad asset");
  }
  const side = (number: unknown) => {
    if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > CUSTOM_MAP_LIMITS.side) throw new Error("bad size");
    return number;
  };
  const thumbPath = entry.thumbPath;
  if (thumbPath !== undefined && (typeof thumbPath !== "string" || thumbPath !== thumbPathOf(entry.path as string))) {
    throw new Error("bad thumbnail");
  }
  return {
    id: entry.id, path: entry.path as string, mime: mime as CustomMapMime, width: side(entry.width), height: side(entry.height),
    ...(thumbPath === undefined ? {} : { thumbPath }),
  };
}

function parsePlace(value: unknown): CustomPlace {
  if (typeof value !== "object" || value === null) throw new Error("bad place");
  const entry = value as Record<string, unknown>;
  const geometry = cleanGeometry(entry.geometry);
  const kind = entry.kind;
  if (!isCustomPlaceId(entry.placeId) || !(CUSTOM_PLACE_KINDS as readonly unknown[]).includes(kind)
    || entry.placeId.split(".")[1] !== kind || !geometry) throw new Error("bad place");
  if (typeof entry.name !== "string" || entry.name.trim() === "" || [...entry.name].length > CUSTOM_MAP_LIMITS.placeName) {
    throw new Error("bad place name");
  }
  if (typeof entry.revision !== "number" || !Number.isFinite(entry.revision)) throw new Error("bad revision");
  return { placeId: entry.placeId, kind: kind as CustomPlaceKind, name: entry.name, geometry, revision: entry.revision };
}

/**
 * The recipe a GM runner reads back. `replayable` is false when this build has no engine for it:
 * the map stays, its settings can be copied, but nothing may claim to reproduce the original.
 */
export type GeneratedMapRecipe =
  | { readonly replayable: true; readonly recipe: GenerationRecipe }
  | { readonly replayable: false; readonly stored: Readonly<Record<string, unknown>>; readonly namesOnly?: true };

/** Where a generated map came from. The recipe reaches GM runners only. */
export interface GeneratedMapOrigin {
  readonly engine: string;
  readonly version: string;
  readonly recipe?: GeneratedMapRecipe;
}

export interface CustomMapParts {
  readonly asset: CustomMapAsset;
  readonly places: readonly CustomPlace[];
  /** Absent on an uploaded image. */
  readonly generation?: GeneratedMapOrigin;
}

const ORIGIN_TEXT = /^[a-z0-9][a-z0-9.-]{0,63}$/;

function parseGeneration(value: unknown): GeneratedMapOrigin {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("bad generation");
  const { engine, version, recipe, ...rest } = value as Record<string, unknown>;
  if (Object.keys(rest).length > 0 || typeof engine !== "string" || !ORIGIN_TEXT.test(engine)
    || typeof version !== "string" || !ORIGIN_TEXT.test(version)) throw new Error("bad generation");
  if (recipe === undefined) return { engine, version };
  if (typeof recipe !== "object" || recipe === null || Array.isArray(recipe)) throw new Error("bad recipe");
  const parsed = parseGenerationRecipe(recipe);
  const namesOnly = parsed.ok && parsed.recipe.kind === 'city' && parsed.recipe.nameStyle === 'custom' && !parsed.recipe.dictionary;
  return {
    engine,
    version,
    recipe: parsed.ok && !namesOnly ? { replayable: true, recipe: parsed.recipe }
      : { replayable: false, stored: recipe as Record<string, unknown>, ...(namesOnly ? { namesOnly: true } : {}) },
  };
}

/** The image, places and origin of a custom map as `table_maps_view` projects them; throws on anything else. */
export function parseCustomMapParts(asset: unknown, places: unknown, generation?: unknown): CustomMapParts {
  if (!Array.isArray(places)) throw new Error("bad places");
  return {
    asset: parseAsset(asset),
    places: places.map(parsePlace),
    ...(generation === undefined ? {} : { generation: parseGeneration(generation) }),
  };
}

export interface CustomMapLabels {
  /** The map's own title, in every locale. */
  readonly title: string;
  readonly region: LocalizedText;
  readonly landmark: LocalizedText;
  /** The credit line: the GM uploaded it. */
  readonly attribution: string;
}

/**
 * The map source the engine shows for a custom map: the uploaded image as a raster asset, the two
 * custom kinds, and every drawn place with its outline and anchor. Entries are the places' names.
 */
export function customMapGeometry(asset: CustomMapAsset, places: readonly CustomPlace[], title: string) {
  return {
    id: CUSTOM_MAP_SOURCE_ID,
    title: { en: title, "zh-TW": title },
    asset: { kind: "raster" as const, name: `${asset.id}.${CUSTOM_MAP_EXTENSION[asset.mime]}`, width: asset.width, height: asset.height },
    kinds: [{ id: "region", shape: "region" }, { id: "landmark", shape: "point" }] as const,
    places: places.map((place) => ({ id: place.placeId, kind: place.kind, anchor: geometryAnchor(place.geometry), geometry: place.geometry })),
    links: [],
  };
}

export function customMapSource(asset: CustomMapAsset, places: readonly CustomPlace[], labels: CustomMapLabels): MapSource {
  const geometry = customMapGeometry(asset, places, labels.title);
  return { ...geometry, format: MAP_SOURCE_FORMAT, layers: [], attribution: { text: labels.attribution, licence: CUSTOM_MAP_RIGHTS_VERSION },
    kinds: geometry.kinds.map((kind) => ({ ...kind, claimable: true, label: labels[kind.id] })),
  };
}

/** Entries for a custom map: each drawn place's name, and nothing else. */
export function customMapEntries(places: readonly CustomPlace[]): MapEntries {
  return { entries: places.map((place) => ({ id: place.placeId, name: place.name, sections: [] })) };
}

/** A pixel point of the image as a unit point inside it. */
export function unitInside(frame: MapFrame, point: FramePoint): [number, number] {
  const [x, y, width, height] = frame;
  const clamp = (value: number) => Math.min(1, Math.max(0, roundCoordinate(value)));
  return [clamp((point.x - x) / width), clamp((point.y - y) / height)];
}

/** A circle's radius from its centre to a second point, as a fraction of the image width, within the server's range. */
export function circleRadius(frame: MapFrame, centre: FramePoint, edge: FramePoint): number {
  const distance = Math.hypot(edge.x - centre.x, edge.y - centre.y) / frame[2];
  return Math.min(CUSTOM_MAP_LIMITS.maxRadius, Math.max(10 ** -COORDINATE_PLACES, roundCoordinate(distance)));
}

export function isUploadMime(value: unknown): value is CustomMapMime {
  return (CUSTOM_MAP_MIMES as readonly unknown[]).includes(value);
}
