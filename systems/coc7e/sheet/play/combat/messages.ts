import type { AbstractIntlMessages } from "next-intl";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/**
 * The combat tab's labels (`cocCombat.*`), one lazy chunk per locale that loads with the tab:
 * a CoC sheet's first load (技能) never fetches them.
 */
/** One promise per locale (React's `use` needs the same one on every render); a failed one stays until a retry. */
export const loadCocCombatMessages = retryableLocaleLoad<AbstractIntlMessages>((locale) => {
  const catalog: Promise<AbstractIntlMessages> = (locale === "zh-TW" ? import("./messages/zh-TW.json") : import("./messages/en.json")).then(
    (module) => module.default as AbstractIntlMessages,
  );
  // Marked fulfilled the way React tracks a thenable, so `use` reads a loaded catalog without
  // suspending again when the tab opens a second time.
  void catalog.then((value) => Object.assign(catalog, { status: "fulfilled", value }), () => {});
  return catalog;
});
