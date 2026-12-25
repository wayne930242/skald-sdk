import type { TurnOrderProfile, TurnOrderRegistration } from "@skald/sheet-sdk/modules/systems";

/** Fate Condensed hands the turn on: whoever acted picks the next (〈回合次序〉 scenes.turn-order), ADR 0030. */
export const fateTurnOrder: readonly TurnOrderRegistration[] = [
  {
    systemSlug: "fate-condensed",
    loadProfile: async () => (await import("@skald/system-fate/data/fate-condensed/turn-order.json")).default as TurnOrderProfile,
  },
];
