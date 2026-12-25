"use client";

import { createContext, useContext } from "react";

/**
 * Which organization sheet a System's field renders in, and at which table (ADR 0014): what a
 * crew sheet's claims need to reach the table's map through `TableMapsPort`. The organization
 * sheet host provides it; outside one (a print preview, the previewer) it is null and the field
 * shows no map controls.
 */
export interface OrganizationSheetScope {
  readonly tableId: string;
  readonly organizationId: string;
  /** The organization's name, as the table lists it. */
  readonly name: string;
}

const OrganizationSheetScopeContext = createContext<OrganizationSheetScope | null>(null);

export const OrganizationSheetScopeProvider = OrganizationSheetScopeContext.Provider;

export function useOrganizationSheetScope(): OrganizationSheetScope | null {
  return useContext(OrganizationSheetScopeContext);
}
