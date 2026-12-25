import type { AbstractIntlMessages } from "next-intl";
import { hostEditionParts } from "./host-edition";
import { createLazyMessages } from "@skald/sheet-sdk/modules/character/ui/play/messages";

/**
 * The editors' labels (`cocPlay.editor.*`), one lazy chunk per locale that loads with the
 * edit-only chunk: a play load of a CoC sheet never fetches them.
 */
export const loadCocEditMessages = createLazyMessages((locale) => {
  const pending: Promise<AbstractIntlMessages> = Promise.all([
    locale === "zh-TW" ? import("../../messages/edit.zh-TW.json") : import("../../messages/edit.en.json"),
    hostEditionParts?.editorMessages(locale),
  ]).then(([{ default: { cocPlay } }, hostMessages]) => ({
    cocPlay: { ...cocPlay, editor: { ...cocPlay.editor, ...hostMessages } },
  }));
  // Marked the way React's `use` reads it, so a later mount renders without suspending.
  void pending.then((value) => Object.assign(pending, { status: "fulfilled", value }), () => {});
  return pending;
});
