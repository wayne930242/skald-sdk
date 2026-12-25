"use client";

import { use, useMemo, type ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import { loadSheetsCatalog } from "./sheets-labels";

/** Wraps a rules sheet in its labels on top of the play view's (suspends until they load). */
export function SheetsCatalog({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const messages = useMessages();
  const sheets = use(loadSheetsCatalog(locale));
  const merged = useMemo(() => ({ ...messages, ...sheets }), [messages, sheets]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}
