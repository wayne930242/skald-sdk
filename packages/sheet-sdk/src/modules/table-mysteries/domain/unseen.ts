import type { MysteryView } from "./view";

/** The newest reveal time among the clues this viewer sees, or null when none is revealed. */
export function latestReveal(view: MysteryView): string | null {
  let latest: string | null = null;
  for (const mystery of view.mysteries)
    for (const clue of mystery.clues)
      if (clue.revealedAt && (latest === null || Date.parse(clue.revealedAt) > Date.parse(latest)))
        latest = clue.revealedAt;
  return latest;
}

/**
 * How many clues were revealed after `lastSeen` (the newest reveal the viewer saw in the tab; null
 * before the first visit). GM runners hand clues out themselves, so they never have unseen ones.
 */
export function unseenReveals(view: MysteryView, lastSeen: string | null): number {
  if (view.role === "gm") return 0;
  const since = lastSeen === null ? Number.NEGATIVE_INFINITY : Date.parse(lastSeen);
  let count = 0;
  for (const mystery of view.mysteries)
    for (const clue of mystery.clues)
      if (clue.revealedAt && Date.parse(clue.revealedAt) > since) count += 1;
  return count;
}
