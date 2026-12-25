import type { Mystery } from "./model";

/** How a mystery reads in the tab: 準備中 (GM runners only), 調查中 or 已解謎. */
export type MysteryPhase = "draft" | "open" | "solved";

export function mysteryPhase(m: Pick<Mystery, "status"> & { visibility?: "gm" | "table" }): MysteryPhase {
  if (m.visibility === "gm") return "draft";
  return m.status === "solved" ? "solved" : "open";
}

/**
 * A mystery stays solved when the theory that solved it is amended or removed (a GM runner
 * reopens it). True when it is solved and no whole-mystery theory is solved any more, so the GM is
 * offered to reopen it.
 */
export function solvedWithoutTheory(m: Pick<Mystery, "status" | "theories">): boolean {
  return m.status === "solved" && !m.theories.some((t) => t.questionId === null && t.status === "solved");
}
