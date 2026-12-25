"use client";

import { preloadableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/*
 * A play tab loads when it first opens: the view opens on 技能, so the other tabs stay out of the
 * CoC sheet's first load. `preload` loads it ahead.
 */
const combat = preloadableLazy(() => import("./combat-tab").then((module) => module.CombatTab));
const investigator = preloadableLazy(() => import("./investigator-tab").then((module) => module.InvestigatorTab));
const backstory = preloadableLazy(() => import("./backstory-tab").then((module) => module.BackstoryTab));

export const CombatTab = combat.Component;
export const InvestigatorTab = investigator.Component;
export const BackstoryTab = backstory.Component;

export const preloadTab = {
  combat: combat.preload,
  investigator: investigator.preload,
  backstory: backstory.preload,
} as const;

/** Loads every lazy play tab (tests, and a hover on the tab list). */
export function preloadCocPlayTabs(): Promise<unknown> {
  return Promise.all([combat.preload(), investigator.preload(), backstory.preload()]);
}
