import type { AbstractIntlMessages } from "next-intl";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { withEditionMessages } from "../domain/edition-messages";
import { hostEditionFollowUps } from "./host-edition";

/** The follow-ups' labels (`cocFollowUp.*`, with a host edition's laid over them): small chunks per locale, loaded with the follow-ups. */
export const loadCocFollowUpMessages = retryableLocaleLoad<AbstractIntlMessages>((locale) => {
  const catalog: Promise<AbstractIntlMessages> = Promise.all([
    locale === "zh-TW" ? import("./messages/zh-TW.json") : import("./messages/en.json"),
    hostEditionFollowUps?.messages(locale),
  ]).then(([own, edition]) => withEditionMessages(own.default, edition));
  // Marked fulfilled the way React tracks a thenable, so `use` reads a loaded catalog without
  // suspending again: a dialog opened after the preload renders at once.
  void catalog.then((value) => Object.assign(catalog, { status: "fulfilled", value }), () => {});
  return catalog;
});
