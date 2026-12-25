"use client";

import { createContext, useContext } from "react";

/**
 * What the CoC roll dialog may do besides rolling, for the row that opened it: pin a skill to the
 * favorites (☆) and open the value's editor (✎). The row provides it around its roll dialog; a
 * roll without a row (a weapon, a bare renderer) offers neither. An action is absent when the
 * viewer may not write.
 */
export interface CocRollActions {
  pin?: { pinned: boolean; toggle: () => void };
  edit?: () => void;
  /** Loads what `edit` opens, called when the dialog shows ✎. */
  prepareEdit?: () => void;
}

export const CocRollActionsContext = createContext<CocRollActions | null>(null);

export function useCocRollActions(): CocRollActions | null {
  return useContext(CocRollActionsContext);
}
