import { constrainIn, type Camera, type MapFrame } from "./map-camera";

/** A device-local camera uses art coordinates, not a portable GM broadcast rectangle. */
export function parseLastCamera(raw: string): Camera | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== "object" || !("x" in value && "y" in value && "zoom" in value)) return null;
  const { x, y, zoom } = value;
  if (typeof x !== "number" || typeof y !== "number" || typeof zoom !== "number" || ![x, y, zoom].every(Number.isFinite)) return null;
  return { x, y, zoom };
}

export function restoreCamera(camera: Camera, frame: MapFrame): Camera {
  return constrainIn(frame, camera);
}
