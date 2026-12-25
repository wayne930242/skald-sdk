import { COC7E_CLASSIC_SLUG, type Coc7eFamilySlug } from "@skald/types/system";
import { hostRulesOf } from "./edition-rules";
import { COC_PLAY_PATHS as paths } from "./paths";
import type { SanEditionState, SanLossEntry } from "./san-loss";
import { readPath } from "./vitals";

/** What the card's edition needs to take a sanity loss. */
export function sanEditionOf(
  slug: Coc7eFamilySlug,
  data: Record<string, unknown>,
  sanCurrent: number,
  history: readonly SanLossEntry[],
  pow: number,
): SanEditionState {
  return hostRulesOf(slug)?.sanEdition(data, pow) ?? {
    system: COC7E_CLASSIC_SLUG,
    // The SAN at the start of the game day: the current SAN with today's recorded losses back
    dayStartSan: sanCurrent + history.reduce((sum, entry) => sum + (entry.scope === "day" ? entry.amount : 0), 0),
    indefinite: readPath(data, paths.indefinite) === true,
  };
}
