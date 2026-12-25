"use client";

import type { RollFollowUpCharacter } from "../roll-follow-ups";
import { useLiveSheet } from "../live-sheet";
import { applyWrites, revertChanges, type AppliedChange } from "./changes";
import { claim, stored, type FollowUpStore } from "./state";

const CHANGES = "applied.changes";
const UNDONE = "applied.undone";
const UNDOING = "applied.undoing";
const BUSY = "busy";

/**
 * The writes one follow-up applied, in order, and their undo, kept in the desk's state for the
 * result: once applied, a reopened card shows the applied row and its undo, never the apply again.
 * A write goes through the sheet's own write path and is saved at once; a failed save puts the
 * values back.
 */
export function useAppliedChanges(character: RollFollowUpCharacter, store: FollowUpStore, onFailed: () => void) {
  useLiveSheet(character);
  const changes = stored<AppliedChange[]>(store.state, CHANGES, []);
  const undone = stored(store.state, UNDONE, false);

  const apply = async (writes: object): Promise<boolean> => {
    if (!character.writable || Object.keys(writes).length === 0) return Object.keys(writes).length === 0;
    const applied = applyWrites(character, writes);
    try {
      await character.save();
    } catch {
      revertChanges(character, applied);
      onFailed();
      return false;
    }
    store.updateState((state) => ({ ...state, [CHANGES]: [...stored<AppliedChange[]>(state, CHANGES, []), ...applied] }));
    return true;
  };

  const undo = async (): Promise<boolean> => {
    let latest: AppliedChange[] = [];
    const claimed = claim(store.updateState, (state) => {
      latest = stored<AppliedChange[]>(state, CHANGES, []);
      if (!latest.length || state[UNDONE] === true || state[UNDOING] === true) return null;
      return { ...state, [UNDOING]: true };
    });
    if (!claimed) return false;
    try {
      revertChanges(character, latest);
      await character.save();
      store.updateState((state) => ({ ...state, [UNDONE]: true }));
      return true;
    } catch {
      onFailed();
      return false;
    } finally {
      store.updateState((state) => ({ ...state, [UNDOING]: false }));
    }
  };

  return { changes, undone, apply, undo };
}

/**
 * One click at a time: a follow-up's roll or write runs once even when the button is pressed twice,
 * or the card is closed and reopened while it runs (the flag lives in the desk's state).
 */
export function useBusy(store: FollowUpStore) {
  const busy = stored(store.state, BUSY, false);
  const run = async (task: () => Promise<void>) => {
    if (!claim(store.updateState, BUSY)) return;
    try {
      await task();
    } finally {
      store.updateState((state) => ({ ...state, [BUSY]: false }));
    }
  };
  return { busy, run };
}
