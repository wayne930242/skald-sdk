"use client";

import { lockedSheetOption } from "@skald/sheet-sdk/modules/systems";
import { useTableSetupSheet } from "@skald/sheet-sdk/modules/systems/ui/table-setup-sheet";

/** The credit rating slot of `data/<slug>/options.json`. */
export const CREDIT_RATING_SLOT = "creditRating";

/**
 * Whether the table's setup locks credit rating for this viewer: the setup sets the slot with
 * policy `locked`, and locks bind the viewer (D2: players; never the table's owner or approved GM
 * assistants, D7). False on a vault sheet or outside a table. Display only, as every lock is.
 */
export function useCreditRatingLocked(): boolean {
  const port = useTableSetupSheet();
  return !!port?.locksApply && lockedSheetOption(port.setup?.config, CREDIT_RATING_SLOT);
}
