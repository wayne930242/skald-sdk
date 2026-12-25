"use client";

import { preloadableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/*
 * A play tab loads when it first opens: the view opens on 角色, so the other tabs stay out of the
 * sheet's first load (D&D sheet extra over CoC ≤ 60 KB). `preload` loads it ahead.
 */
const combat = preloadableLazy(() => import("./combat-tab").then((module) => module.CombatTab));
const spells = preloadableLazy(() => import("./spells-tab").then((module) => module.SpellsTab));
const features = preloadableLazy(() => import("./features-tab").then((module) => module.FeaturesTab));
// 物品 also needs the item catalog (shop, equip slots, carried weight): it loads with the tab.
const items = preloadableLazy(() => import("./items-tab-intl").then((module) => module.loadItemsTab()));

export const CombatTab = combat.Component;
export const SpellsTab = spells.Component;
export const FeaturesTab = features.Component;
export const ItemsTab = items.Component;

/** Loads every lazy play tab. */
export function preloadPlayTabs(): Promise<unknown> {
  return Promise.all([combat.preload(), spells.preload(), features.preload(), items.preload()]);
}
