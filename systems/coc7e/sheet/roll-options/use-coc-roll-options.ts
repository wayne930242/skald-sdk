"use client";

import { useSystemPluginUi } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-provider";
import type { CustomRollOptionsModule, RollGestureOptions } from "@skald/sheet-sdk/modules/rolls/ui/dice/use-roll-gesture";

/** The CoC dice rule (`coc7`) whose `rollOptions` registration holds the CoC dialog. */
export const COC_DICE_RULE = "coc7";

interface CocRollOptionsInput {
  targetValue?: number;
  showBonusDice: boolean;
  showDifficulty: boolean;
  minDice?: number;
  maxDice?: number;
}

/**
 * The options of a CoC roll button: the CoC dialog registered for the `coc7` rule (with
 * 送到), or, where no plugin UI is mounted (a bare renderer), the shared bonus/penalty dice and
 * difficulty dialog.
 */
export function useCocRollOptions({
  targetValue,
  showBonusDice,
  showDifficulty,
  minDice = -2,
  maxDice = 2,
}: CocRollOptionsInput): Pick<RollGestureOptions, "controls" | "limits" | "customOptions"> {
  const { rollOptions } = useSystemPluginUi();
  const options = rollOptions.get(COC_DICE_RULE);
  const load = showBonusDice ? options?.withBonusDice : options?.otherRolls;
  if (!load) {
    return {
      controls: { cocBonusDice: showBonusDice, cocDifficulty: showDifficulty },
      limits: { minBonusDice: minDice, maxBonusDice: maxDice },
    };
  }
  return {
    // The registry types the module loosely: it cannot name the rolls context's dialog props.
    customOptions: {
      load: load as () => Promise<CustomRollOptionsModule>,
      data: { targetValue, showBonusDice, showDifficulty, minDice, maxDice },
    },
  };
}
