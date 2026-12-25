import type { AppKept } from "@skald/sheet-sdk/modules/systems";

/** What an Investigator's card records for itself: the sanity losses still counted, and the Mythos shocks. */
export const COC_APP_KEPT: readonly AppKept[] = [
  { at: "ui>coc>sanLoss", keep: "joined", id: "at" },
  { at: "ui>coc>mythosShocks", keep: "furthest" },
];
