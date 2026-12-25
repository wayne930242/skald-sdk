import type { TurnOrderProfile, TurnOrderRegistration } from "@skald/sheet-sdk/modules/systems";

/** D&D 2024 orders turns by rolled initiative (SRD 5.2.1 〈Combat〉 Initiative), ADR 0030. */
export const dndTurnOrder: readonly TurnOrderRegistration[] = [
  {
    systemSlug: "dnd5e-2024",
    loadProfile: async () => (await import("@skald/system-dnd5e/data/dnd5e-2024/turn-order.json")).default as TurnOrderProfile,
    loadCharacterInitiative: async () => (await import("./initiative")).dndCharacterInitiative,
  },
];
