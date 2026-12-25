import type { ComponentType } from "react";
import { defineHostPort } from "./host-ports";

export interface OrganizationWizardPaneProps {
  readonly tableId: string;
  /** The organization template whose wizard runs. */
  readonly templateId: string;
  /** Re-enters the wizard on this organization of the table and template. */
  readonly organizationId?: string;
  /** 「回到組織」 and a run that cannot open: the tab shows its organizations again, at once. */
  onClose(): void;
  /** The run made or rewrote an organization: the tab shows it. */
  onDone(organizationId: string | null): void;
}

/**
 * The organization wizard inside the session's 隊伍 pane (ADR 0014), so making one
 * does not leave the table, lent by the play route's composition, which wires
 * Character Creation with the Organizations commit: the chat and the rest of the session stay
 * mounted while it runs. Without it (a host outside a session) the Organizations tab links to the
 * wizard's address. Kept out of Organizations so binding it loads no wizard code.
 */
export const organizationWizardPane = defineHostPort<ComponentType<OrganizationWizardPaneProps>>("organizationWizardPane");
