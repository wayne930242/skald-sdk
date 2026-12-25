import { keepScale, outlineRoom, resizeOutline } from "./area-outline";
import { toNormalized, type MapFrame as SourceFrame } from "./coordinates";
import { MAX_ZOOM, minZoom, scaleAt, visibleRect, type Camera, type MapFrame, type Rect, type Size } from "./map-camera";
import { frameRect } from "./map-frame";
import type { AreaHandle } from "./play-area";

/** Only the draft uses the outline as its screen. The board continues to render the full viewport. */
export interface FramingDraft {
  readonly box: Size;
  readonly outline: Size;
  readonly camera: Camera;
}

/** Fit exactly, including letterboxing and extreme aspect ratios from another device. A small
 * selection at the map's zoom limit gets a smaller outline, not a different selection. */
export function fitFraming(frame: MapFrame, rect: Rect): FramingDraft {
  const box = frame.screen;
  const room = outlineRoom(box);
  const scale = Math.min(room.width / rect.width, room.height / rect.height, scaleAt(frame, frame.maxZoom ?? MAX_ZOOM));
  const outline = { width: rect.width * scale, height: rect.height * scale };
  const zoom = scale / scaleAt({ city: frame.city, screen: outline }, 1);
  return { box, outline, camera: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, zoom } };
}

/** Grips change only the outline. Neither the map scale nor its centre moves. */
export function reshapeFraming(city: Rect, draft: FramingDraft, handle: AreaHandle, dx: number, dy: number): FramingDraft {
  const outline = resizeOutline(draft.outline, handle, dx, dy, outlineRoom(draft.box));
  return { ...draft, outline, camera: keepScale(city, draft.camera, draft.outline, outline) };
}

export function framedRect(city: Rect, draft: FramingDraft): Rect {
  return visibleRect({ city, screen: draft.outline }, draft.camera);
}

/** A portable broadcast may extend off the art. A whiteboard always crops to the source. */
export function whiteboardRect(source: SourceFrame, rect: Rect) {
  return frameRect(toNormalized(source, rect), toNormalized(source, { x: rect.x + rect.width, y: rect.y + rect.height }));
}

/** Preserve the renderer's physical zoom limit. A grip can expose more than the whole art;
 * allow a pan from there without snapping back to the normal minimum zoom. */
export function gestureFrame(frame: MapFrame, draft: FramingDraft): MapFrame {
  const screen = draft.outline;
  const maxZoom = scaleAt(frame, frame.maxZoom ?? MAX_ZOOM) / scaleAt({ city: frame.city, screen }, 1);
  const inner = { ...frame, screen, maxZoom };
  return { ...inner, minZoom: Math.min(minZoom(inner), draft.camera.zoom) };
}
