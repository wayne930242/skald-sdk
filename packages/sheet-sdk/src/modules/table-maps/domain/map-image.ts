/**
 * What a new map image is (ADR 0029 §上傳壓縮、縮圖與快取): the browser scales the picked file
 * to at most 4096 px on its longest side, never crops it, and encodes it as WebP at quality 0.82,
 * with a 256 px WebP thumbnail beside it. The server only checks: a new image that
 * is not WebP, or is larger, is refused. Images made before stay as they are.
 */
export const MAP_IMAGE_POLICY = {
  mime: "image/webp",
  maxSide: 4096,
  quality: 0.82,
  thumbSide: 256,
  /** The thumbnail's byte cap (the database's `thumb_bytes` range). */
  thumbBytes: 256 * 1024,
  /**
   * The most pixels a picked file may have, read from its header before it is decoded: the area of
   * the 8192 px square uploads once allowed (256 MB as RGBA). A larger picture could exhaust
   * a phone's memory in the decoder, so it is refused with its own message instead.
   */
  maxDecodePixels: 8192 * 8192,
} as const;

/**
 * Why a host could not prepare a picked file: it is not a picture the browser decodes, it could
 * not be encoded, or it has more than `maxDecodePixels`. `prepareMapImage` rejects with an Error
 * whose message is one of these.
 */
export type MapImagePrepareError = "decode" | "encode" | "pixels";

export interface PixelBox {
  readonly width: number;
  readonly height: number;
}

/**
 * The size an image of `width` x `height` gets when its longest side may be at most `side` px:
 * the same aspect, never enlarged, at least 1 px a side.
 */
export function fitWithin(width: number, height: number, side: number): PixelBox {
  if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0 && side > 0)) {
    throw new RangeError("bad image size");
  }
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The thumbnail object beside an image: `{table}/{asset}.thumb.webp`. */
export function thumbPathOf(imagePath: string): string | null {
  const match = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\.(?:png|jpg|webp)$/.exec(imagePath);
  return match ? `${match[1]}/${match[2]}.thumb.webp` : null;
}
