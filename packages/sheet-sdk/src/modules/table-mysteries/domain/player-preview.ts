import type { Clue, Pin } from "./model";
/** A clue's card: a page clue shows its page's excerpt and first image (ADR 0036). */
export function clueCard(c: Clue, at: string) {
  return {
    key: `clue:${c.id}`,
    kind: "clue" as const,
    title: c.title,
    detail: c.detail ?? c.excerpt,
    icon: c.icon,
    image: c.image,
    imageSrc: c.imageSrc,
    pageId: c.pageId,
    space: c.space,
    at,
    position: c.position,
  };
}
/**
 * A GM page clue as players get it: the release's title, masked excerpt and image,
 * which a GM runner's projection carries beside the GM page's own. Every other clue is as it is.
 */
export function asPlayersSee<C extends Clue>(c: C): C {
  if (c.space !== "gm" || !("playerTitle" in c)) return c;
  const shown = c as C & { playerTitle?: string; playerExcerpt?: string; playerImageSrc?: string };
  const { excerpt: _excerpt, imageSrc: _imageSrc, ...rest } = shown;
  return {
    ...rest,
    title: shown.playerTitle ?? c.title,
    ...(shown.playerExcerpt ? { excerpt: shown.playerExcerpt } : {}),
    ...(shown.playerImageSrc ? { imageSrc: shown.playerImageSrc } : {}),
  } as C;
}

/** A preview has no reveal side effect. Pins must already be filtered for the reader. */
export function playerCards(clues: readonly Clue[], pins: readonly Pin[]) {
  return [
    ...clues.flatMap((c) => (c.revealedAt ? [clueCard(asPlayersSee(c), c.revealedAt)] : [])),
    ...pins.map((p) => ({
      key: `pin:${p.pageId}`,
      kind: "pin" as const,
      title: p.title,
      at: p.pinnedAt,
      position: p.position,
    })),
  ];
}
