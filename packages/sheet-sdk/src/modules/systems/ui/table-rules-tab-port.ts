import { defineHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";

/** The most a plugin tab's request may hold (it rides in the session URL as `?view=`). */
export const TABLE_RULES_TAB_REQUEST_MAX = 200;

/** Whether `view` is a request a plugin tab may be opened with: short, printable, no spaces. */
export function isTableRulesTabRequest(view: string | null | undefined): view is string {
  return !!view && view.length <= TABLE_RULES_TAB_REQUEST_MAX && /^[\w.:-]+$/.test(view);
}

/**
 * Opens the table rules plugin's own session tab (ADR 0015 `tableTab`) on a view of its own, such
 * as a 派系 tab centred on an organization (`focus:o:<id>`). The plugin defines what `view`
 * means; the session only carries it (`?tab=<tab>&view=<view>`). The session registers it for the
 * sheets it shows when the viewer has the plugin's tab; without it a sheet offers no such link.
 */
export interface TableRulesTabOpener {
  open(view: string): void;
}

export const tableRulesTabOpener = defineHostPort<TableRulesTabOpener>("tableRulesTabOpener");

/**
 * What the plugin's tab was last opened on: `view` from the link or the opener, and `seq`, which
 * grows with each request so the tab can follow a second one while it stays mounted.
 */
export interface TableRulesTabRequest {
  readonly view: string | null;
  readonly seq: number;
}

export const tableRulesTabRequest = defineHostPort<TableRulesTabRequest>("tableRulesTabRequest");
