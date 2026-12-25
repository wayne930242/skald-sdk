import type { TravelRules } from "@skald/sheet-sdk/modules/systems";

/**
 * D&D 2024's part of the table map (ADR 0029 §旅行時間): its SRD 5.2.1 travel rules, loaded the
 * first time the 旅行時間 panel opens at a D&D 2024 table. A light manifest: no data until then.
 */
export const dnd5eTableMaps = {
  systemSlug: "dnd5e-2024",
  loadTravelRules: (): Promise<TravelRules> => import("./travel-rules").then((module) => module.loadDnd5eTravelRules()),
} as const;
