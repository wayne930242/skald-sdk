"use client";

import type { ComponentProps } from "react";
import { RollControl } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import { useCocRollOptions } from "./use-coc-roll-options";

type CocRollButtonProps = Omit<ComponentProps<typeof RollControl>, "controls" | "limits" | "customOptions" | "openForm"> & {
  /** The roll takes bonus or penalty dice (a skill, characteristic or weapon hit). */
  showBonusDice?: boolean;
  /** The System's roll rules judge a declared difficulty. */
  showDifficulty: boolean;
};

/** A CoC roll button: a tap rolls; a long-press, a right-click or Shift+Enter opens the CoC dialog. */
export function CocRollButton({ showBonusDice = true, showDifficulty, targetValue, ...props }: CocRollButtonProps) {
  const options = useCocRollOptions({ targetValue, showBonusDice, showDifficulty });
  return <RollControl {...props} targetValue={targetValue} {...options} />;
}
