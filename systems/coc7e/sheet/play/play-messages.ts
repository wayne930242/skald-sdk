import type { AbstractIntlMessages } from "next-intl";
import { createLazyMessages, loadSheetPlayMessages } from "@skald/sheet-sdk/modules/character/ui/play/messages";
import { withEditionMessages } from "../../domain/edition-messages";
import { hostEditionParts } from "./host-edition";

/**
 * The play view's own labels (`cocPlay.*`) with the shared play parts' (`sheetPlay.*`), one lazy
 * chunk per locale: they load with the play view, never with the shared first-load catalog or the
 * CoC system catalog, and the view suspends once for both.
 */
export const loadCocPlayMessages = createLazyMessages((locale) => {
  const own = locale === "zh-TW"
    ? import("../../messages/play.zh-TW.json").then((module) => module.default as AbstractIntlMessages)
    : import("../../messages/play.en.json").then((module) => module.default as AbstractIntlMessages);
  return Promise.all([own, hostEditionParts?.messages(locale), loadSheetPlayMessages(locale)])
    .then(([play, edition, shared]) => ({ ...withEditionMessages(play, edition?.play), ...shared }));
});
