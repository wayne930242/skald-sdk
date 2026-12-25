import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

type Messages = Record<string, unknown>;

/** The dialog's labels (`cocRoll.*`): a small chunk per locale, loaded with the dialog. */
export const loadCocRollMessages = retryableLocaleLoad<Messages>((locale) => {
  const catalog: Promise<Messages> = (locale === "zh-TW" ? import("./messages/zh-TW.json") : import("./messages/en.json")).then(
    (module) => module.default as Messages,
  );
  // Marked fulfilled the way React tracks a thenable, so `use` reads a loaded catalog without
  // suspending again: a dialog opened after the preload renders at once.
  void catalog.then((value) => Object.assign(catalog, { status: "fulfilled", value }), () => {});
  return catalog;
});
