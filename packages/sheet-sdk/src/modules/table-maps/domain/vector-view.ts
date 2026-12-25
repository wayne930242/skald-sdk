/**
 * How a vector street map (ADR 0038) lines up with the board. The board is the source's Web
 * Mercator window, `width` units wide; the vector renderer (MapLibre) draws the whole world as
 * 512·2^z pixels at zoom z. Our camera is the only camera: the renderer is told the centre's
 * longitude and latitude and the zoom that gives the same pixels per board unit.
 */
import type { ScalePoint } from "./measure-circle";
import type { BoardPoint, Camera, MapFrame, Rect } from "./map-camera";
import { projectMercator, unprojectMercator, type LonLat } from "./projection";
import type { MapProjection } from "./source-model";

/** `map-camera`'s `scaleAt`, restated so the camera module can import this one without a cycle. */
const scaleAt = ({ city, screen }: MapFrame, zoom: number) => zoom * Math.min(screen.width / city.width, screen.height / city.height);

/** The renderer's world size at zoom 0, in CSS px. */
export const VECTOR_TILE_SIZE = 512;

/** What the board width is as a share of the whole world's width. */
const worldShare = (projection: MapProjection) => (projection.east - projection.west) / 360;

/** The renderer zoom that shows `scale` CSS px per board unit of a board `width` units wide. */
export function vectorZoom(projection: MapProjection, width: number, scale: number): number {
  return Math.log2(scale * width / worldShare(projection) / VECTOR_TILE_SIZE);
}

/** CSS px per board unit at renderer zoom `zoom`: the inverse of `vectorZoom`. */
export function vectorScale(projection: MapProjection, width: number, zoom: number): number {
  return VECTOR_TILE_SIZE * 2 ** zoom * worldShare(projection) / width;
}

/**
 * The closest camera zoom a vector map allows on this screen: the renderer's `displayMaxZoom`.
 * Unlike a tiled map there is no 64× clamp and no play-area headroom: past this zoom the overlay's
 * float32 SVG coordinates drift from the street map (ADR 0038 D3).
 */
export function vectorMaxZoom(frame: MapFrame, projection: MapProjection, displayMaxZoom: number): number {
  return vectorScale(projection, frame.city.width, displayMaxZoom) / scaleAt(frame, 1);
}

/** The camera zoom that shows the street map at renderer zoom `zoom` (a far jump's landing zoom). */
export const cameraZoomFor = vectorMaxZoom;

/** A board point's longitude and latitude. */
export function boardToLonLat(projection: MapProjection, city: Rect, point: BoardPoint): LonLat {
  return unprojectMercator(projection, [(point.x - city.x) / city.width, (point.y - city.y) / city.height]);
}

/** Where a longitude and latitude lie on the board. */
export function lonLatToBoard(projection: MapProjection, city: Rect, lonLat: LonLat): BoardPoint {
  const [u, v]: ScalePoint = projectMercator(projection, lonLat);
  return { x: city.x + u * city.width, y: city.y + v * city.height };
}

/** The renderer camera centred on a board point at `scale` CSS px per board unit. */
export function vectorCamera(projection: MapProjection, city: Rect, centre: BoardPoint, scale: number): { center: LonLat; zoom: number } {
  return { center: boardToLonLat(projection, city, centre), zoom: vectorZoom(projection, city.width, scale) };
}

/** The renderer camera for our camera: the same centre and the same pixels per board unit. */
export function vectorView(projection: MapProjection, frame: MapFrame, camera: Camera): { center: LonLat; zoom: number } {
  return vectorCamera(projection, frame.city, camera, scaleAt(frame, camera.zoom));
}

/** Where a vector map's archive, fonts and icons are: read from its pointer, or beside its archive. */
export interface VectorEndpoints {
  readonly archive: string;
  /** A MapLibre glyphs template with `{fontstack}` and `{range}`. */
  readonly glyphs: string;
  /** The sprite base; the style appends its flavour (`/light`). */
  readonly sprite: string;
}

const https = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
};

/**
 * A pointer document (`osm/planet.json`, ADR 0038 §託管): `{ url, assets: { glyphs, sprite } }`,
 * all https. Anything else is null, never guessed.
 */
export function parseVectorPointer(raw: unknown): VectorEndpoints | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { url, assets } = raw as { url?: unknown; assets?: unknown };
  if (!https(url) || typeof assets !== "object" || assets === null) return null;
  const { glyphs, sprite } = assets as { glyphs?: unknown; sprite?: unknown };
  if (!https(glyphs) || !glyphs.includes("{fontstack}") || !glyphs.includes("{range}") || !https(sprite)) return null;
  return { archive: url, glyphs, sprite };
}

/** An archive named directly: its fonts and icons sit in `assets/` beside it, as on `maps.skald.tw`. */
export function endpointsBeside(archive: string): VectorEndpoints {
  const base = new URL("assets/", archive).href;
  return { archive, glyphs: `${base}fonts/{fontstack}/{range}.pbf`, sprite: `${base}sprites/v4` };
}
