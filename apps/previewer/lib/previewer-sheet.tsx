"use client";

import { Suspense, use, useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { LoadedSystem } from "@skald/types/system";
import { ClientSystemIntlProvider, SystemProvider } from "@skald/sheet-sdk/components/providers";
import { QuillLoader } from "@skald/sheet-sdk/components/skeletons";
import { MemorySheetHost } from "@skald/sheet-sdk/modules/character/ui/sheet-host";
import { readCharacterFormulaRuntime, type CharacterFormulaRuntime } from "@skald/sheet-sdk/modules/sheet-schema";
import { SystemPluginGate } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-gate";
import { compileBuiltinFixtureArtifact } from "@skald/sheet-sdk/modules/templates/sheet-artifact";
import { getSystemMessages, loadSystem, loadSystemPrint, type PreviewMode } from "./systems";
import { RollLog } from "./roll-log";
import { CharacterBar, type CharacterSource } from "./character-bar";
import { initialCharacter, readStoredCharacter, storeCharacter } from "./characters";
import { packsKey, usePreviewPacks } from "./content-packs";
import { PackBar } from "./pack-bar";

/** Systems whose sheet reads content packs (docs/content-packs.md). */
const PACK_SYSTEMS: ReadonlySet<string> = new Set(["dnd5e-2024"]);

type CharacterData = Record<string, unknown>;

export interface PreviewSystem {
  system: LoadedSystem;
  formulaRuntime: CharacterFormulaRuntime | undefined;
}

/** One load per system for the page's lifetime: React reads a settled promise synchronously. */
const systemLoads = new Map<string, Promise<PreviewSystem>>();

export function loadPreviewSystem(slug: string): Promise<PreviewSystem> {
  let load = systemLoads.get(slug);
  if (!load) {
    load = (async () => {
      const { system, data } = await loadSystem(slug);
      // The template's formulas, compiled by the SDK's template compiler as Skald publishes them.
      const { compiledArtifact } = compileBuiltinFixtureArtifact(slug, data);
      const formulaRuntime = readCharacterFormulaRuntime({ templateVersionId: `preview:${slug}`, compiledArtifact, derivedOverrides: {} }) ?? undefined;
      return { system, formulaRuntime };
    })();
    systemLoads.set(slug, load);
    // A failed load is not kept: the next opening tries again.
    load.catch(() => systemLoads.delete(slug));
  }
  return load;
}

/** The previewer owns browser storage for built-ins; imported packs stay in memory. */
export function SheetBody({
  preview,
  slug,
  mode,
  initialData,
  onChange,
  onClosePrint,
}: {
  preview: PreviewSystem;
  slug: string;
  mode: PreviewMode;
  initialData: CharacterData;
  onChange?: (data: CharacterData) => void;
  onClosePrint: () => void;
}) {
  const { system, formulaRuntime } = preview;
  const store = useCallback((data: CharacterData) => storeCharacter(slug, data), [slug]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] [&>.skald-template]:min-w-0" data-preview-sheet={slug} data-preview-mode={mode}>
      <MemorySheetHost system={system} formulaRuntime={formulaRuntime} initialData={initialData} mode={mode}
        onChange={system.runtime?.builtinTemplate ? store : onChange} loadSystemPrint={loadSystemPrint}
        onClosePrint={onClosePrint} footer={(sheet) => <RollLog system={system} sheet={sheet} />} />
    </div>
  );
}

function LoadedPreview({
  load,
  slug,
  locale,
  mode,
  onClosePrint,
}: {
  load: Promise<PreviewSystem>;
  slug: string;
  locale: string;
  mode: PreviewMode;
  onClosePrint: () => void;
}) {
  const preview = use(load);
  const { system } = preview;
  const [character, setCharacter] = useState(() => initialCharacter(slug, system.defaultData));
  const packs = usePreviewPacks();
  const readsPacks = PACK_SYSTEMS.has(slug);
  const replace = useCallback((source: CharacterSource, data: CharacterData) => {
    storeCharacter(slug, data);
    setCharacter((current) => ({ key: current.key + 1, source, data }));
  }, [slug]);

  return (
    <SystemProvider system={system}>
      <SystemPluginGate system={system} fallback={<SheetLoader />}>
        <SystemMessagesProvider slug={slug} locale={locale}>
          <CharacterBar
            slug={slug}
            source={character.source}
            defaultData={system.defaultData}
            onReplace={replace}
            currentData={() => readStoredCharacter(slug) ?? character.data}
          />
          {readsPacks && <PackBar />}
          <SheetBody
            key={readsPacks ? `${character.key}:${packsKey(packs)}` : character.key}
            preview={preview}
            slug={slug}
            mode={mode}
            initialData={character.data}
            onClosePrint={onClosePrint}
          />
        </SystemMessagesProvider>
      </SystemPluginGate>
    </SystemProvider>
  );
}

/**
 * The system's messages over the app's. Rendered inside the gate, which waits for messages that
 * load on demand, so it reads them loaded.
 */
export function SystemMessagesProvider({ slug, locale, children }: { slug: string; locale: string; children: ReactNode }) {
  return <ClientSystemIntlProvider systemMessages={getSystemMessages(slug, locale)}>{children}</ClientSystemIntlProvider>;
}

export function SheetLoader() {
  const t = useTranslations("previewer");
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-20 text-sm text-muted-foreground">
      <QuillLoader size="lg" />
      {t("loading")}
    </div>
  );
}

const subscribeNothing = () => () => {};

/** A system's sheet in one mode, client-side only: the character lives in this browser. */
export function PreviewerSheet({
  slug,
  locale,
  mode,
  onClosePrint,
}: {
  slug: string;
  locale: string;
  mode: PreviewMode;
  onClosePrint: () => void;
}): ReactNode {
  // Client only: the sheet reads localStorage, which the server render does not have.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!mounted) return <SheetLoader />;
  const load = loadPreviewSystem(slug);
  return (
    <Suspense fallback={<SheetLoader />}>
      <LoadedPreview load={load} slug={slug} locale={locale} mode={mode} onClosePrint={onClosePrint} />
    </Suspense>
  );
}
