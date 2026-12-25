import type { ComponentType } from "react";
import type { LoadedSystem } from "@skald/types/system";
import { defineHostPort } from "./host-ports";

/** What an organization sheet hands its print preview: the data on screen, unsaved edits included. */
export interface OrganizationPrintProps {
  system: LoadedSystem;
  data: Record<string, unknown>;
  editable: boolean;
  setupMode: boolean;
  onClose: () => void;
}

/**
 * The print preview of an organization sheet (ADR 0014), lent by the play route's composition
 * (the print registry is composition-only). A host without it shows no print button. Kept out of
 * the print modules so binding it loads no print code.
 */
export const organizationPrintPort = defineHostPort<() => Promise<ComponentType<OrganizationPrintProps>>>("organizationPrint");
