import type { MapProjection } from "./source-model";
import { vectorMaxZoom } from "./vector-view";

export interface BoardPoint { readonly x: number; readonly y: number }

export interface Size { width: number; height: number }
export interface Rect extends BoardPoint, Size {}
export interface Camera extends BoardPoint { zoom: number }
export interface MapFrame {
  city: Rect; screen: Size; maxZoom?: number;
  /** A fixed viewfinder may temporarily include extra space beyond the art. */
  minZoom?: number;
  /**
   * A world map's play area (ADR 0034 §遊戲範圍), part of `city` in the same units: the camera
   * shows no less than it fits and never pans outside it. `city` stays the whole art.
   */
  bounds?: Rect | null;
}

/**
 * What limits how close a viewport may zoom: a fixed factor (`false`), a tiled map's native
 * resolution (`true`), or a vector street map's display zoom on this screen.
 */
export type CameraZoomLimit = boolean | { readonly vector: { readonly projection: MapProjection; readonly displayMaxZoom: number } };

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;
export const ZOOM_STEP = 1.5;
/** How far past a tiled map's native resolution the camera may go: the top tile level, scaled up. */
export const TILE_OVERZOOM = 2;
/** How much closer than its fitted size a play area may be shown. */
export const AREA_HEADROOM = 2;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function cityCenter(city: Rect, zoom = MIN_ZOOM): Camera {
  return { x: city.x + city.width / 2, y: city.y + city.height / 2, zoom };
}

/** Allow the waterfront to reach the centre, but never pan the whole city out of sight. */
export function constrain(city: Rect, camera: Camera, maxZoom = MAX_ZOOM, minimum = MIN_ZOOM): Camera {
  return { x: clamp(camera.x, city.x, city.x + city.width), y: clamp(camera.y, city.y, city.y + city.height),
    zoom: clamp(camera.zoom, minimum, maxZoom) };
}

/** The camera inside the frame: in its play area when it has one, else with its centre on the art. */
export function constrainIn(frame: MapFrame, camera: Camera): Camera {
  const maxZoom = frame.maxZoom ?? MAX_ZOOM, bounds = frame.bounds;
  if (!bounds) return constrain(frame.city, camera, maxZoom, frame.minZoom);
  const zoom = clamp(camera.zoom, minZoom(frame), maxZoom), scale = scaleAt(frame, zoom);
  // An axis the screen shows whole stays centred on the area; a closer one keeps the screen inside it.
  const along = (centre: number, start: number, size: number, seen: number) => seen >= size
    ? start + size / 2 : clamp(centre, start + seen / 2, start + size - seen / 2);
  return { x: along(camera.x, bounds.x, bounds.width, frame.screen.width / scale),
    y: along(camera.y, bounds.y, bounds.height, frame.screen.height / scale), zoom };
}

/** The zoom that shows `rect` whole on the screen, as large as it fits. */
function fitZoom(frame: MapFrame, rect: Size): number {
  const fit = Math.min(frame.screen.width / rect.width, frame.screen.height / rect.height) / scaleAt(frame, 1);
  return Number.isFinite(fit) ? fit : MIN_ZOOM;
}

/** The farthest zoom: the whole art, or the play area fitted to the screen. */
export function minZoom(frame: MapFrame): number {
  if (frame.minZoom !== undefined) return frame.minZoom;
  const maxZoom = frame.maxZoom ?? MAX_ZOOM, bounds = frame.bounds;
  if (!bounds) return MIN_ZOOM;
  return clamp(fitZoom(frame, bounds), MIN_ZOOM, maxZoom);
}

/**
 * The closest zoom a viewport allows: `TILE_OVERZOOM` times a tiled map's native resolution, else
 * `MAX_ZOOM`. A play area always fills the screen, with `AREA_HEADROOM` more, however small it is
 * on the whole map (the top tile level is scaled up past its native size). A vector street map
 * stops at its `displayMaxZoom`, whatever the play area (`vectorMaxZoom`).
 */
export function cameraMaxZoom(frame: MapFrame, zoomLimit: CameraZoomLimit): number {
  if (typeof zoomLimit === "object") return vectorMaxZoom(frame, zoomLimit.vector.projection, zoomLimit.vector.displayMaxZoom);
  const base = zoomLimit ? tileMaxZoom(frame) * TILE_OVERZOOM : MAX_ZOOM;
  return frame.bounds ? Math.max(base, fitZoom(frame, frame.bounds) * AREA_HEADROOM) : base;
}

/** Where the map opens and 全圖 returns: the play area, else `home` (a source's or a city's places), else the whole art. */
export function homeCamera(frame: MapFrame, home: Rect | null): Camera {
  const rect = frame.bounds ?? home;
  return rect ? fitRect(frame, rect) : cityCenter(frame.city);
}

export function scaleAt({ city, screen }: MapFrame, zoom: number) {
  return zoom * Math.min(screen.width / city.width, screen.height / city.height);
}

/** One CSS pixel per top-level art pixel (a tiled map's detail zoom), with a hard limit for small screens. */
export function tileMaxZoom(frame: MapFrame): number {
  return clamp(1 / scaleAt(frame, 1), MIN_ZOOM, 64);
}

/** Screen viewport expressed in the original SVG coordinates; also the overview's outline. */
export function visibleRect(frame: MapFrame, camera: Camera): Rect {
  const scale = scaleAt(frame, camera.zoom);
  const width = frame.screen.width / scale, height = frame.screen.height / scale;
  return { x: camera.x - width / 2, y: camera.y - height / 2, width, height };
}

export function panBy(frame: MapFrame, camera: Camera, dx: number, dy: number): Camera {
  const scale = scaleAt(frame, camera.zoom);
  return constrainIn(frame, { ...camera, x: camera.x - dx / scale, y: camera.y - dy / scale });
}

/** Keep the world point under `from` at `to`, including a pinch whose midpoint moves. */
export function zoomAt(frame: MapFrame, camera: Camera, factor: number, from: BoardPoint, to = from): Camera {
  const zoom = clamp(camera.zoom * factor, minZoom(frame), frame.maxZoom ?? MAX_ZOOM);
  const oldScale = scaleAt(frame, camera.zoom), scale = scaleAt(frame, zoom);
  const cx = frame.screen.width / 2, cy = frame.screen.height / 2;
  return constrainIn(frame, { zoom, x: camera.x + (from.x - cx) / oldScale - (to.x - cx) / scale,
    y: camera.y + (from.y - cy) / oldScale - (to.y - cy) / scale });
}

/**
 * Centres a target at a readable zoom. `readable` is the least CSS pixels per art unit: a source
 * map's district labels are about 6 SVG units high, so 2.4 gives them at least 14 pixels; a raster
 * map's labels scale with its image and pass their own.
 */
export function frameTarget(frame: MapFrame, camera: Camera, target: BoardPoint, readable = 2.4): Camera {
  return constrainIn(frame, { ...target, zoom: Math.max(camera.zoom, 2.5, readable / scaleAt(frame, 1)) });
}

/** Centre a visible place without changing zoom; use the shared map's detail zoom only for a far target. */
export function centreTarget(frame: MapFrame, camera: Camera, target: BoardPoint, nearZoom: number): Camera {
  const view = visibleRect(frame, camera);
  const shown = target.x >= view.x && target.x <= view.x + view.width && target.y >= view.y && target.y <= view.y + view.height;
  return constrainIn(frame, { ...target, zoom: shown ? camera.zoom : Math.max(camera.zoom, nearZoom) });
}

/** The camera that shows `rect` whole, centred, as large as the screen allows (within the zoom range). */
export function fitRect(frame: MapFrame, rect: Rect): Camera {
  return constrainIn(frame, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, zoom: fitZoom(frame, rect) });
}

export function overviewPoint(city: Rect, relativeX: number, relativeY: number): BoardPoint {
  return { x: city.x + city.width * clamp(relativeX, 0, 1), y: city.y + city.height * clamp(relativeY, 0, 1) };
}

export const distance = (a: BoardPoint, b: BoardPoint) => Math.hypot(a.x - b.x, a.y - b.y);
export const isDrag = (start: BoardPoint, next: BoardPoint) => distance(start, next) >= 5;
