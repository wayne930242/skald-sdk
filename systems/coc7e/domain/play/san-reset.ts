import type { Coc7eFamilySlug } from "@skald/types/system";
import { sanLossScope } from "./edition-rules";
import { COC_PLAY_PATHS as paths } from "./paths";
import type { SanLossEntry, SanWrites } from "./san-loss";

/**
 * Run by the player: the SAN loss counter of this edition's scope starts again at 0. Statuses
 * stay; they end by their own rules. Nothing to write when the scope holds no loss. Its own module:
 * it loads with the reset's confirm, not with the play view.
 */
export function planSanLossReset(system: Coc7eFamilySlug, history: readonly SanLossEntry[]): SanWrites {
  const scope = sanLossScope(system);
  const kept = history.filter((entry) => entry.scope !== scope);
  return kept.length === history.length ? {} : { [paths.sanLoss]: kept };
}
