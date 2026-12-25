"use client";

import { useMemo, useRef } from "react";
import type { DiceVisibility } from "@skald/dice";
import type { RollConfig } from "@skald/dice/roll-expression";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { useRollAction } from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";
import { useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { seedSanFollowUp, type SanCheckSeed } from "../../roll-follow-ups/san-seed";
import { useCocPlay } from "./play-context";

/** A SAN roll (no push). Bind the chosen loss to this roll before its result card opens. */
export function useSanRoll(label: string) {
  const { model, values } = useCocPlay();
  return useSanRollFor(label, model.vitals.san.current, values);
}

export function useSanRollFor(label: string, current: number, values: Record<string, unknown>) {
  const config = useMemo<RollConfig>(() => ({ expression: `{{#coc[${current}]}}`, bonusDice: { enabled: false } }), [current]);
  const action = useRollAction(values, config, label, { rollKey: "san" });
  const context = useRollOptional();
  const pending = useRef(false);
  return async (seed: SanCheckSeed, bonusDie = false, visibility?: DiceVisibility) => {
    if (!context || pending.current) return;
    pending.current = true;
    let seeded = false;
    const stop = context.onRollResult(({ entry }) => {
      if (seeded || entry.rollKey !== "san" || entry.followsId || entry.label !== label) return;
      seeded = true;
      useRollPanelStore.getState().updateFollowUp(entry.id, (state) => seedSanFollowUp(state, seed));
    });
    try {
      await action.trigger(0, "regular", undefined, bonusDie ? { bonusPenalty: 1 } : undefined, visibility);
    } finally {
      pending.current = false;
      stop();
    }
  };
}
