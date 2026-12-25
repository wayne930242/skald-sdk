"use client";

import { use, useMemo, type ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages, type AbstractIntlMessages } from "next-intl";

import { loadCocEditMessages } from "../edit-messages-cache";

type Tree = Record<string, unknown>;

/** The surrounding catalog with `cocPlay.editor` added under the play view's `cocPlay`. */
function withEditor(messages: Tree, edit: Tree): Tree {
  const play = (messages.cocPlay ?? {}) as Tree;
  const editor = ((edit.cocPlay ?? {}) as Tree).editor;
  return { ...messages, cocPlay: { ...play, editor } };
}

/** Wraps an edit-only part of the play view in its labels (suspends until they load). */
export function EditCatalog({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const messages = useMessages() as Tree;
  const edit = use(loadCocEditMessages(locale)) as Tree;
  const merged = useMemo(() => withEditor(messages, edit), [messages, edit]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged as AbstractIntlMessages}>
      {children}
    </NextIntlClientProvider>
  );
}
