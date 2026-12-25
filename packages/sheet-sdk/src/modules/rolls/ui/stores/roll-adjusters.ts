// The mounted sheets that can change their own finished rolls. A store of functions, as
// roll-shortcut-store.ts, because the chat and the sheet (whose RollProvider sends) share no
// React ancestor that could lend one to the other.
import { useSyncExternalStore } from "react";
import type { AdjustmentRoll, RollAdjustmentChange, RollAdjustmentOutcome } from "@skald/sheet-sdk/modules/rolls/domain/adjust-roll";
import type { RollPanelEntry } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";
import { diceDispatchManager } from "../roll-sink";
import { useRollPanelStore } from "./roll-panel-store";
import { useRollSessionStore } from "./roll-session-store";

export interface RollAdjuster {
  /** The character its rolls are sent as; absent for one that rolls as the account alone. */
  readonly characterId: string | undefined;
  readonly adjust: (entryId: string, change: RollAdjustmentChange, messageId?: string) => Promise<RollAdjustmentOutcome>;
  /** The message `adjust` would post for this change now. */
  readonly message: (entry: RollPanelEntry, change: RollAdjustmentChange, messageId: string) => AdjustmentRoll;
}

const adjusters = new Set<RollAdjuster>();
const listeners = new Set<() => void>();
const publish = () => { for (const listener of [...listeners]) listener(); };

export function registerRollAdjuster(adjuster: RollAdjuster): () => void {
  adjusters.add(adjuster);
  publish();
  return () => {
    adjusters.delete(adjuster);
    publish();
  };
}

const entryOf = (entryId: string) => useRollPanelStore.getState().results.find((item) => item.id === entryId);
function adjusterOf(entry: RollPanelEntry | undefined): RollAdjuster | undefined {
  return entry && [...adjusters].findLast(({ characterId }) => characterId === entry.characterId);
}

/** Whether the sheet that rolled this desk result is there to send a change of it. */
export const canSendAdjustment = (entryId: string): boolean => !!adjusterOf(entryOf(entryId));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** `canSendAdjustment`, followed: the sheet may close under the chat, or open. */
export const useCanSendAdjustment = (entryId: string): boolean =>
  useSyncExternalStore(subscribe, () => canSendAdjustment(entryId), () => false);

/** `announceAdjustment` of the sheet that rolled this result, from anywhere on the page. */
export async function announceDeskAdjustment(entryId: string, change: RollAdjustmentChange, messageId?: string): Promise<RollAdjustmentOutcome> {
  return (await adjusterOf(entryOf(entryId))?.adjust(entryId, change, messageId)) ?? "unavailable";
}

/**
 * The message `announceDeskAdjustment` would post for this change now, for a caller that must be able
 * to post it without the desk (`postAdjustmentMessage`); null when the roll or its sheet is not there.
 */
export function deskAdjustmentMessage(entryId: string, change: RollAdjustmentChange, messageId: string): AdjustmentRoll | null {
  const entry = entryOf(entryId);
  return (entry && adjusterOf(entry)?.message(entry, change, messageId)) ?? null;
}

/**
 * Posts a change whose roll is no longer on the desk (the page was loaded again) into `tableId`'s chat;
 * false when it is not there. The chat keeps the message under its own id, so one it already has is
 * not posted twice.
 */
export async function postAdjustmentMessage(roll: AdjustmentRoll, tableId: string): Promise<boolean> {
  const here = () => {
    const { currentTableId, currentUserId } = useRollSessionStore.getState();
    return currentTableId === tableId && currentUserId === roll.rollerId;
  };
  if (!here()) return false;
  if ((await diceDispatchManager.dispatch(roll)).success) return true;
  return here() && useRollSessionStore.getState().sendDiceRoll(roll);
}
