/**
 * The play-area picker's outline:
 * a fixed outline centred in the picker's map. The viewer pans and zooms the map under it and the
 * part of the map inside it is the area. Dragging its edges or corners changes only its shape on
 * the screen; the map stays where it is.
 *
 * The camera is framed on the outline: its screen is the outline, so `zoom` 1 fits the whole map
 * in the outline, and a play area's bounds (the whole map) keep the outline on the map.
 */
import { roundCoordinate } from "./coordinates";
import { scaleAt, visibleRect, type Camera, type MapFrame, type Rect, type Size } from "./map-camera";
import { MIN_AREA_SIDE, type AreaHandle, type PlayArea } from "./play-area";

/** Screen px left free around the outline, for its 44 px grips on the edges. */
export const OUTLINE_MARGIN = 24;
/** The outline's smallest side on the screen, in px. */
export const MIN_OUTLINE = 64;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** The space the outline may take in a picker map of size `box`. */
export function outlineRoom(box: Size): Size {
  return { width: Math.max(MIN_OUTLINE, box.width - 2 * OUTLINE_MARGIN), height: Math.max(MIN_OUTLINE, box.height - 2 * OUTLINE_MARGIN) };
}

/** The largest outline of `shape`'s width:height that fits `room`. */
export function outlineFor(shape: Size, room: Size): Size {
  const ratio = shape.width / shape.height;
  if (!Number.isFinite(ratio) || ratio <= 0) return room;
  const width = Math.min(room.width, room.height * ratio);
  return { width: clamp(width, MIN_OUTLINE, room.width), height: clamp(width / ratio, MIN_OUTLINE, room.height) };
}

/**
 * The outline after its grip `handle` is dragged by (dx, dy) screen px from `start`. It stays
 * centred, so the opposite edge moves too and the dragged edge follows the pointer.
 */
export function resizeOutline(start: Size, handle: AreaHandle, dx: number, dy: number, room: Size): Size {
  const sx = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const sy = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;
  // A stored frame from a different screen may start narrower than the normal grip limit.
  // Allow it to grow continuously without snapping the untouched axis to that limit.
  return {
    width: clamp(start.width + 2 * sx * dx, Math.min(start.width, MIN_OUTLINE), room.width),
    height: clamp(start.height + 2 * sy * dy, Math.min(start.height, MIN_OUTLINE), room.height),
  };
}

/**
 * The camera frame of `outline` over the art `city`: the outline never leaves the map, and its
 * closest zoom leaves each side of the area at least `MIN_AREA_SIDE` of the map (at zoom `z` the
 * outline's narrower share is `1 / z`).
 */
export function outlineFrame(city: Rect, outline: Size): MapFrame & { maxZoom: number } {
  return { city, screen: outline, bounds: city, maxZoom: 1 / MIN_AREA_SIDE };
}

/** The camera that keeps the map's scale on the screen when the outline changes from `from` to `to`. */
export function keepScale(city: Rect, camera: Camera, from: Size, to: Size): Camera {
  return { ...camera, zoom: camera.zoom * scaleAt({ city, screen: from }, 1) / scaleAt({ city, screen: to }, 1) };
}

/** The part of the map inside the outline, as stored shares (an axis wider than the map is the whole axis). */
export function outlineArea(frame: MapFrame, camera: Camera): PlayArea {
  const { city } = frame, seen = visibleRect(frame, camera);
  const share = (n: number, start: number, size: number) => roundCoordinate(clamp((n - start) / size, 0, 1));
  return { u0: share(seen.x, city.x, city.width), v0: share(seen.y, city.y, city.height),
    u1: share(seen.x + seen.width, city.x, city.width), v1: share(seen.y + seen.height, city.y, city.height) };
}

/** The part of the art a picker map of size `box` shows around the outline. */
export function boxView(frame: MapFrame, camera: Camera, box: Size): Rect {
  const scale = scaleAt(frame, camera.zoom), width = box.width / scale, height = box.height / scale;
  return { x: camera.x - width / 2, y: camera.y - height / 2, width, height };
}
