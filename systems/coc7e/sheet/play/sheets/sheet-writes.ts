"use client";

import { useCallback, useContext, useMemo, useRef } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import type { SimpleDiceRoll } from "@skald/dice";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { diceDispatchManager } from "@skald/sheet-sdk/modules/rolls/ui/roll-sink";
import { RollDeskScope, useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { useRollSessionStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-session-store";
import { liveData, useLiveSheet } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/live-sheet";
import { applyWrites, revertChanges, type AppliedChange } from "../../../roll-follow-ups/model";
import { useCocPlay } from "../play-context";

/**
 * A rules sheet's writes: applied through the sheet's own write path (`setField`, one path each)
 * and recorded, so the undo reverts exactly what they changed and keeps an edit made since (the
 * follow-ups' rule, `revertChanges`). Read-only viewers get nothing written.
 */
export function useSheetWrites() {
  const { data, setField, editable } = useCocPlay();
  const character = useMemo(() => ({ data, setField }), [data, setField]);
  // The sheet stays mounted after it closes, so an undo from the toast reverts against the latest data
  useLiveSheet(character);
  const apply = useCallback(
    (writes: object): AppliedChange[] => (editable && Object.keys(writes).length > 0 ? applyWrites(character, writes) : []),
    [character, editable],
  );
  const undo = useCallback((changes: readonly AppliedChange[]) => {
    if (editable && changes.length > 0) revertChanges(character, changes);
  }, [character, editable]);
  /** The sheet's data now, with writes landed since this render (a tick after its dice animation). */
  const current = useCallback(() => liveData(character), [character]);
  return { editable, apply, undo, current };
}

/** A toast for an applied change, with its undo (one tap, then the button is gone). */
export function toastWithUndo(message: string, undoLabel: string, onUndo: () => void) {
  let done = false;
  toast.success(message, {
    duration: 10_000,
    action: {
      label: undoLabel,
      onClick: () => {
        if (done) return;
        done = true;
        onUndo();
      },
    },
  });
}

/**
 * A chat line recording what a sheet applied (「HP 10 → 4」), in a table only: the same result-only
 * message the roll follow-ups post under a roll, without one. It goes to the sheet's own audience
 * (a hidden creature's is the GM), else to the table's current one, as a roll does. An undo or a late
 * result comes after the GM may have left the sheet, so once a line went to the GM only, the later
 * lines of the same opening do too. Call it in the dialog's content, which mounts once per opening.
 * False outside a table or when the line could not be sent.
 */
export function useSheetNote() {
  const roll = useRollOptional();
  const desk = useContext(RollDeskScope);
  const gmOnly = useRef(false);
  return useCallback(async (label: string, value: number): Promise<boolean> => {
    const { currentUserId, currentUserName, sendDiceRoll } = useRollSessionStore.getState();
    if (!roll?.isInSession || !currentUserId || !currentUserName) return false;
    const visibility = gmOnly.current ? "gm" : (desk?.audience ?? useRollPanelStore.getState().audience);
    gmOnly.current = visibility === "gm";
    const payload: SimpleDiceRoll = {
      id: nanoid(),
      timestamp: new Date(),
      rollerId: currentUserId,
      rollerName: currentUserName,
      characterId: roll.characterId,
      characterName: roll.characterName,
      ...(roll.onBehalf && roll.characterId ? { onBehalf: true as const } : {}),
      visibility,
      type: "simple",
      notation: "",
      rolls: [],
      total: value,
      label,
    };
    const dispatched = await diceDispatchManager.dispatch(payload);
    return dispatched.success || (await sendDiceRoll(payload));
  }, [roll, desk]);
}
