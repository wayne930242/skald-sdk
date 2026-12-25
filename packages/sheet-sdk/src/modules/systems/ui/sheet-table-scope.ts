"use client";

import { createContext, useContext } from "react";
import { useOrganizationSheetScope } from "./organization-sheet-scope";

/**
 * The table a System's field or wizard part renders at when no organization sheet holds it yet:
 * the organization wizard running in the session's 隊伍 pane. What reaches the table's map
 * (`tableMapEmbed`) and its relations (the faction tracker) needs the table's id.
 */
export interface SheetTableScope {
  readonly tableId: string;
}

const SheetTableScopeContext = createContext<SheetTableScope | null>(null);

export const SheetTableScopeProvider = SheetTableScopeContext.Provider;

/** The table this field renders at: its organization sheet's, else the wizard run's; null outside a table. */
export function useSheetTableId(): string | null {
  const organization = useOrganizationSheetScope();
  const scope = useContext(SheetTableScopeContext);
  return organization?.tableId ?? scope?.tableId ?? null;
}
