import { use } from "react";
import { createTranslator, useLocale } from "next-intl";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
const load = retryableLocaleLoad((locale) =>
  locale === "zh-TW"
    ? import("@skald/system-fate/data/fate-condensed/messages/v2-session/zh-TW.json")
    : import("@skald/system-fate/data/fate-condensed/messages/v2-session/en.json"));
export function useSessionLabels() {
  const locale = useLocale();
  return createTranslator({ locale, messages: use(load(locale)).default });
}
