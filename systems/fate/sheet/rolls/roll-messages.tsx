"use client";

import { use, useMemo, type ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/**
 * The roll tray's own labels (`fateRolls.*`): one small chunk per locale, loaded when a roll
 * surface first mounts, never with the Fate core catalog or the play shell.
 */
type Messages = Record<string, unknown>;

/** One load per locale (React's `use` needs the same promise); a failed chunk stays until a retry. */
export const loadFateRollMessages = retryableLocaleLoad<Messages>((locale) =>
  locale === "zh-TW"
    ? import("@skald/system-fate/data/fate-condensed/messages/v2-rolls/zh-TW.json").then((module) => module.default as Messages)
    : import("@skald/system-fate/data/fate-condensed/messages/v2-rolls/en.json").then((module) => module.default as Messages));

/** Adds the roll labels to whatever the surrounding provider has (the play view's and the System's). */
export function FateRollMessages({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const rolls = use(loadFateRollMessages(locale));
  const messages = useMessages();
  const merged = useMemo(() => ({ ...messages, ...rolls }), [messages, rolls]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}
