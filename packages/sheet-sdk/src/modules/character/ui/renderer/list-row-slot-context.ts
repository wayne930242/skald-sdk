"use client";

import { createContext, type ReactNode } from "react";
import type { ListEntry } from "@skald/types/schema";

/** What a System draws in one list besides the list's own rows. Without a provider the list is unchanged. */
export interface ListRowSlots {
  /** The list it is for; a list inside a row is another one. */
  readonly fieldId: string;
  /** Drawn instead of a row, its remove button included; null for a row the list draws itself. */
  replace(entry: ListEntry): ReactNode | null;
  /** Under a row the list draws itself; on a phone at the end of the row's last line. */
  aside(entry: ListEntry): ReactNode;
  /** After the last row. */
  readonly after?: ReactNode;
}

export const ListRowSlotContext = createContext<ListRowSlots | null>(null);
