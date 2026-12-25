"use client";

import type { TableSetupProvider } from "@skald/sheet-sdk/modules/systems";
import { useTableSetupSheet } from "@skald/sheet-sdk/modules/systems/ui/table-setup-sheet";
import { fateOptionsSheetProvider } from "../../options/sheet-provider";
import { readFateOptionItems } from "../../options/setup";
import { FATE_TABLE_SETUP_ID } from "../../table-setup/config";
import { fateTableSetupProvider } from "../../table-setup/manifest";
import { useFatePlay } from "../play/play-context";

/**
 * D5 on a table copy (ADR 0016): the host's apply prompt, for those who may write the card, when
 * its table has a setup: for the recipe in the template's option slots (ADR 0031), and for an
 * older setup's Fate part until the GM saves it in the new form. Nothing on a vault sheet, outside
 * a table or on a read-only sheet.
 */
export function FateTableSetupPrompt() {
  const port = useTableSetupSheet();
  const { data, editable, update } = useFatePlay();
  if (!port?.setup || !editable) return null;
  const { ApplyPrompt } = port;
  const { config } = port.setup;
  const items = readFateOptionItems(config.options?.values);
  const options = Object.keys(items.axes).length > 0;
  const legacy = config.system?.[FATE_TABLE_SETUP_ID] !== undefined;
  return <>
    {options && <ApplyPrompt provider={fateOptionsSheetProvider as TableSetupProvider} data={data} update={update} />}
    {legacy && !options && <ApplyPrompt provider={fateTableSetupProvider as TableSetupProvider} data={data} update={update} />}
  </>;
}
