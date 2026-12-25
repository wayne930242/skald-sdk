"use client";

import { useCallback, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { setAtPath, type CharacterData } from "@skald/dice";
import type { FormulaValue } from "@skald/formula";
import type { LoadedSystem } from "@skald/types/system";
import { getValueByPath } from "@skald/sheet-sdk/lib/condition-utils";
import { PrintPreview, type LoadSystemPrint } from "@skald/sheet-sdk/modules/character/ui/print/print-preview";
import { TemplateRenderer } from "@skald/sheet-sdk/modules/character/ui/renderer";
import type { RollPanelSheet } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/post-roll-actions";
import { InteractionModeContext } from "@skald/sheet-sdk/modules/rolls/ui/context/interaction-mode";
import { RollProvider } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import type { CharacterFormulaRuntime } from "@skald/sheet-sdk/modules/sheet-schema";
import { useSystemPluginUi } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-provider";
import { getSheetAdapter } from "./sheet-adapter-resolution";

/** The host's sheet as a roll's follow-up reads and writes it. */
export type MemorySheet = Pick<RollPanelSheet, "data" | "writable" | "setField" | "save">;

/** Nothing to persist: `onChange` already has every write. */
const saveNothing = async () => {};

export interface MemorySheetHostProps {
  system: LoadedSystem;
  formulaRuntime?: CharacterFormulaRuntime;
  initialData: CharacterData;
  mode: "play" | "edit" | "print";
  onChange?: (data: CharacterData) => void;
  loadSystemPrint: LoadSystemPrint;
  onClosePrint?: () => void;
  /** Inside the same roll context as the sheet; e.g. the previewer's roll log. A function gets the live sheet. */
  footer?: ReactNode | ((sheet: MemorySheet) => ReactNode);
}

type PrintProps = Omit<ComponentProps<typeof PrintPreview>, "onClose"> & { onClosePrint?: () => void };

function MemoryPrintPreview({ onClosePrint, ...print }: PrintProps) {
  const [open, setOpen] = useState(true);
  return open && <PrintPreview {...print} onClose={() => { setOpen(false); onClosePrint?.(); }} />;
}

/** Mount inside SystemProvider and a loaded SystemPluginGate. Key by character or draft to reseed. */
export function MemorySheetHost({ system, formulaRuntime, initialData, mode, onChange, loadSystemPrint, onClosePrint, footer }: MemorySheetHostProps) {
  const slug = system.config.id;
  const { sheetAdapters, lazyRuntimeUi } = useSystemPluginUi();
  const adapter = getSheetAdapter(system.config.sheetComponent, sheetAdapters, lazyRuntimeUi, slug);
  const { handlers, optionSources, defaultData, dialogs, playView, playViewModes } = adapter.useAdapter({ system, initialData, ownsCharacter: true });

  const [data, setDataState] = useState(defaultData);
  const current = useRef(data);
  const setData = useCallback((update: CharacterData | ((previous: CharacterData) => CharacterData)) => {
    const next = typeof update === "function" ? update(current.current) : update;
    current.current = next;
    setDataState(next);
    onChange?.(next);
  }, [onChange]);
  const setField = useCallback((path: string, value: unknown) => {
    setData(prev => setAtPath(prev, path, typeof value === "function" ? value(getValueByPath(prev, path)) : value));
  }, [setData]);

  const [derivedOverrides, setOverrides] = useState(() => formulaRuntime?.derivedOverrides ?? {});
  const runtime = useMemo(() => formulaRuntime && { ...formulaRuntime, derivedOverrides }, [formulaRuntime, derivedOverrides]);
  const setOverride = useCallback((field: string, value: FormulaValue) => {
    setOverrides(prev => ({ ...prev, [field]: value }));
  }, []);
  const refreshOverride = useCallback((field: string) => {
    setOverrides(prev => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const sheetMode = mode === "edit" ? "edit" : "play";
  const characterId = `preview-${slug}`;
  const name = data.name || getValueByPath(data, "character.name");
  const characterName = typeof name === "string" ? name : "";
  return (
    <RollProvider characterId={characterId} characterName={characterName}>
      <InteractionModeContext.Provider value={sheetMode}>
        <TemplateRenderer
          schema={system.schema} template={system.template} data={data} onChange={setField} setData={setData}
          handlers={handlers} optionSources={optionSources} editable setupMode={sheetMode === "edit"}
          mode={sheetMode} viewMode="web" characterId={characterId} characterName={characterName}
          formulaRuntime={runtime} onSetDerivedOverride={setOverride} onRefreshDerivedOverride={refreshOverride}
          playView={playView} playViewModes={playViewModes}
        />
        {typeof footer === "function" ? footer({ data, writable: true, setField, save: saveNothing }) : footer}
        {dialogs}
        {mode === "print" && <MemoryPrintPreview system={system} data={data} formulaRuntime={runtime} editable setupMode={false}
          handlers={handlers} optionSources={optionSources} onClosePrint={onClosePrint} loadSystemPrint={loadSystemPrint} />}
      </InteractionModeContext.Provider>
    </RollProvider>
  );
}
