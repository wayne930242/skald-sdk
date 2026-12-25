/** A host-supplied allowlist for this public promotion only, never the scenario's image registry. */
export type PromotionAssets = Readonly<Record<string, string>>;

// The same images/<filename> grammar as the scenario package, without loading the GM document schema.
export const PROMOTION_IMAGE_PATTERN = /^images\/[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.(?:png|jpe?g|webp)$/;

export function promotionImage(asset: string, assets: PromotionAssets): string | null {
  if (asset.length > 127 || !PROMOTION_IMAGE_PATTERN.test(asset) || !Object.hasOwn(assets, asset)) return null;
  const url = assets[asset];
  // Keep a resolved URL safe in both an img src and a quoted CSS url(). Local SDK preview can
  // serve the same public images from its own origin, without giving the author an arbitrary path.
  if (typeof url !== "string" || url.length > 2048 || !/^(?:https?:\/\/|blob:https?:\/\/|\/(?!\/))[a-zA-Z0-9._~%:/?&=+@-]+$/.test(url)) return null;
  try {
    const parsed = new URL(url, "https://preview.invalid");
    // The offline previewer creates these from the compiled package and revokes them on close.
    if (parsed.protocol === "blob:") {
      return typeof location !== "undefined" && url.startsWith(`blob:${location.origin}/`)
        && /^[a-f0-9-]{36}$/i.test(url.slice(url.lastIndexOf("/") + 1)) ? url : null;
    }
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(parsed.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}
