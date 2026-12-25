"use client";

import { createContext } from "react";
import type { ListEntry } from "@skald/types/schema";

/** Optional display label; never changes whether the row can be edited. */
export const ListRowBadgeContext = createContext<((entry: ListEntry) => string | undefined) | null>(null);
