import { Component, Suspense, use, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SystemProvider } from "@skald/sheet-sdk/components/providers";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@skald/sheet-sdk/components/ui/dialog";
import { MemorySheetHost } from "@skald/sheet-sdk/modules/character/ui/sheet-host";
import { mergeSheetPatch } from "@skald/sheet-sdk/modules/systems";
import { SystemPluginGate } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-gate";
import { loadPreviewSystem, SheetLoader, SystemMessagesProvider, type PreviewSystem } from "../previewer-sheet";
import { RollLog } from "../roll-log";
import { isSystemSlug, loadSystemPrint } from "../systems";

export interface ScenarioSheet {
  system: string;
  data: Record<string, unknown>;
}

/** A draft may come from anyone: only a picture it holds itself is shown, never one on another server. */
function withoutRemotePortrait(data: Record<string, unknown>) {
  const { portrait, ...rest } = data;
  const url = portrait && typeof portrait === "object" && "url" in portrait ? portrait.url : portrait;
  return typeof url === "string" && /^(?:data:image\/|blob:)/i.test(url.trim()) ? data : rest;
}

class SheetErrorBoundary extends Component<{ message: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p role="alert">{this.props.message}</p> : this.props.children;
  }
}

function Sheet({ load, sheet, name }: { load: Promise<PreviewSystem>; sheet: ScenarioSheet; name: string }) {
  const locale = useLocale();
  const { system, formulaRuntime } = use(load);
  // A trial copy: what is changed here is neither stored nor written to the draft.
  const [data] = useState(() => ({
    ...mergeSheetPatch(structuredClone(system.defaultData), withoutRemotePortrait(structuredClone(sheet.data))), name,
  }));
  return (
    <SystemProvider system={system}>
      <SystemPluginGate system={system} fallback={<SheetLoader />}>
        <SystemMessagesProvider slug={sheet.system} locale={locale}>
          <MemorySheetHost system={system} formulaRuntime={formulaRuntime} initialData={data} mode="play" loadSystemPrint={loadSystemPrint}
            footer={(host) => <div className="mt-4"><RollLog system={system} sheet={host} /></div>} />
        </SystemMessagesProvider>
      </SystemPluginGate>
    </SystemProvider>
  );
}

/** Opens a scenario character on its System's own sheet. Nothing for a System this SDK does not carry. */
export function OpenSheet({ sheet, name }: { sheet: ScenarioSheet; name: string }) {
  const t = useTranslations("previewer.scenario");
  // Held from the opening on, so a load that failed is tried again by opening the sheet again.
  const [load, setLoad] = useState<Promise<PreviewSystem> | null>(null);
  if (!isSystemSlug(sheet.system)) return null;
  return (
    <Dialog onOpenChange={(open) => { if (open) setLoad(loadPreviewSystem(sheet.system)); }}>
      <DialogTrigger asChild><Button size="sm">{t("openSheet")}</Button></DialogTrigger>
      <DialogContent size="reading" closeLabel={t("close")} aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{name}</DialogTitle></DialogHeader>
        <SheetErrorBoundary message={t("sheetFailed")}>
          <Suspense fallback={<SheetLoader />}>
            {load && <Sheet load={load} sheet={sheet} name={name} />}
          </Suspense>
        </SheetErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
