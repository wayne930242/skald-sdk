import type { RollPanelEntry } from "@skald/sheet-sdk/modules/rolls";
import type { RollFollowUpState } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";

/** The follow-up state keys a SAN check's loss lives under (see `SanFollowUp`). */
export const SAN_SEED_KEYS = {
  success: "success",
  failure: "failure",
  mythos: "mythos",
  deferred: "deferred",
  skipped: "skipped",
  /** The loss was chosen before the check: the follow-up rolls and applies it on its own, once. */
  auto: "auto",
  /**
   * The newer result whose card picked up the loss: a roll took the card before this check's own
   * follow-up showed, so that card applies the loss and keeps its undo.
   */
  carriedTo: "carriedTo",
} as const;

/** The loss the SAN check sheet picked before rolling. */
export interface SanCheckSeed {
  success: string;
  failure: string;
  mythos: boolean;
  /** What another edition's own check keeps with the roll. */
  own?: RollFollowUpState;
}

/**
 * The SAN follow-up's state for a check the play view's SAN check sheet rolled: the picked loss,
 * and `auto` so the follow-up applies it at once (deducted immediately, with an undo). A result
 * whose follow-up already applied a loss is left alone.
 */
export function seedSanFollowUp(state: RollFollowUpState, seed: SanCheckSeed): RollFollowUpState {
  if (Object.hasOwn(state, "loss")) return state;
  const deferred = seed.success === "" && seed.failure === "";
  return {
    ...state,
    [SAN_SEED_KEYS.deferred]: deferred,
    ...seed.own,
    [SAN_SEED_KEYS.success]: seed.success,
    [SAN_SEED_KEYS.failure]: seed.failure,
    [SAN_SEED_KEYS.mythos]: seed.mythos,
    // A check rolled with no loss picked waits for the Keeper to name it on the card
    [SAN_SEED_KEYS.auto]: !deferred,
  };
}

/** The desk as `carriedSanChecks` reads it (`useRollPanelStore`'s state). */
export interface SanDeskView {
  readonly results: readonly Pick<RollPanelEntry, "id" | "rollKey" | "followsId" | "characterId" | "sending">[];
  readonly followUps: Readonly<Record<string, RollFollowUpState>>;
}

/**
 * The SAN checks, older than `latestId`, whose card `latestId`'s card carries: a seeded check whose
 * loss is still waiting (`auto`; its own card was taken by a newer roll before its follow-up
 * showed, and the desk shows follow-ups for the latest result only), or one this card already
 * picked up. Another card's checks are left alone. One still being sent waits: its loss would reach
 * the chat before the check it follows, and a secret loss would be announced. Newest first.
 */
export function carriedSanChecks(desk: SanDeskView, latestId: string, characterId: string | null): string[] {
  const index = desk.results.findIndex((entry) => entry.id === latestId);
  if (index < 0) return [];
  return desk.results.slice(index + 1).flatMap((entry) => {
    if (entry.rollKey !== "san" || entry.followsId || entry.sending) return [];
    if (characterId && entry.characterId && entry.characterId !== characterId) return [];
    const state = desk.followUps[entry.id];
    if (state?.[SAN_SEED_KEYS.skipped] === true) return [];
    const waiting = state?.[SAN_SEED_KEYS.auto] === true || state?.[SAN_SEED_KEYS.carriedTo] === latestId ||
      (state?.[SAN_SEED_KEYS.deferred] === true && !state.loss);
    return waiting ? [entry.id] : [];
  });
}
