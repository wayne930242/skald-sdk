"use client";

import { RollControl } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import type { SheetRollControlProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useCocRollOptions } from "./roll-options/use-coc-roll-options";

export function CocRollControl({
  ariaLabel,
  onRoll,
  rollName,
  targetValue,
  showBonusDice = false,
  showDifficulty = false,
  minDice = -2,
  maxDice = 2,
  className,
  buttonClassName,
}: SheetRollControlProps) {
  const options = useCocRollOptions({ targetValue, showBonusDice, showDifficulty, minDice, maxDice });
  return (
    <RollControl
      ariaLabel={ariaLabel}
      rollName={rollName}
      targetValue={targetValue}
      className={className}
      buttonClassName={buttonClassName}
      {...options}
      onRoll={(payload) =>
        payload.visibility
          ? onRoll(payload.bonusDice, payload.difficulty, undefined, undefined, payload.visibility)
          : onRoll(payload.bonusDice, payload.difficulty)
      }
    />
  );
}
