import type { AbstractIntlMessages } from "next-intl";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { withEditionMessages } from "../../../domain/edition-messages";
import { hostEditionParts } from "../host-edition";

/**
 * The rules sheets' labels (`cocSheets.*`, with the host's further editions laid over them), loaded
 * per locale with the first sheet opened: a play load of a CoC sheet never fetches them.
 */
/** Also called with a sheet's code on a press or open (play-sheets), so the first open suspends once. */
export const loadSheetsCatalog = retryableLocaleLoad<AbstractIntlMessages>((locale) => {
  const pending: Promise<AbstractIntlMessages> = Promise.all([
    locale === "zh-TW" ? import("../../../messages/sheets.zh-TW.json") : import("../../../messages/sheets.en.json"),
    hostEditionParts?.messages(locale),
    hostEditionParts?.development.messages(locale),
  ]).then(([sheets, edition, development]) => withEditionMessages(
    withEditionMessages(sheets.default, edition?.sheets),
    development && { cocSheets: { development } },
  ));
  // Marked the way React's `use` reads it, so a sheet opened again renders without suspending.
  void pending.then((value) => Object.assign(pending, { status: "fulfilled", value }), () => {});
  return pending;
});
