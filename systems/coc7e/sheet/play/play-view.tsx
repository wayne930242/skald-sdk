"use client";

import { createElement, use, useMemo } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import type { LoadedSystem } from "@skald/types/system";
import { useSchemaData, useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useRollData } from "@skald/sheet-sdk/modules/character/ui/renderer/roll-data-context";
import { PlayShell, type PlayShellTab } from "@skald/sheet-sdk/modules/character/ui/play/shell/play-shell";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";
import { useOptionalHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { usePlayWrites } from "@skald/sheet-sdk/modules/character/ui/play/shell/use-play-writes";
import { getCoc7eFamilyMessages } from "../../data-access/family-messages";
import { getCoc7eFamilyData } from "../../data-access/family-data";
import { buildPlayModel, type PlayCatalog } from "../../domain/play/play-model";
import { withMaxOverrides } from "../../domain/play/vitals";
import { cocTableSetupPromptPort } from "../host-ports";
import { AttributesPanel } from "./attributes-panel";
import { EditBanner } from "./edit-banner";
import { CocEditorHost } from "./editor-host";
import { useCocInteraction } from "./interaction";
import { BackstoryTab, CombatTab, InvestigatorTab, preloadTab } from "./lazy-tabs";
import { CocPlayContext, type CocPlayContextValue } from "./play-context";
import { CocSheetsHost, DyingNotice } from "./play-sheets";
import { loadCocPlayMessages } from "./play-messages";
import { editionOf } from "../../domain/play/edition-of";
import { SkillRollShortcuts, SkillsTab, useSkillWrites } from "./skills-tab";
import { CompactVitals, VitalsBar } from "./vitals-bar";
import { CocRollDock } from "./roll-dock";

function PlayLayout() {
  const t = useTranslations("cocPlay.tabs");
  const editing = useCocInteraction().mode === "edit";
  const TableSetupPrompt = useOptionalHostPort(cocTableSetupPromptPort);
  const writes = useSkillWrites();
  const tabs = useMemo<PlayShellTab[]>(() => [
    { id: "skills", label: t("skills"), content: (layout) => <SkillsTab compact={layout === "compact"} writes={writes} /> },
    { id: "combat", label: t("combat"), content: (layout) => <CombatTab compact={layout === "compact"} />, preload: preloadTab.combat },
    { id: "investigator", label: t("investigator"), content: (layout) => <InvestigatorTab compact={layout === "compact"} />, preload: preloadTab.investigator },
    { id: "backstory", label: t("backstory"), content: <BackstoryTab />, preload: preloadTab.backstory },
  ], [t, writes]);
  return (
    <CocEditorHost editing={editing}>
    <CocSheetsHost>
      {!editing && <SkillRollShortcuts />}
      <PlayShell
        marker="coc"
        tabs={tabs}
        banner={<EditBanner />}
        vitals={(layout) => <VitalsBar wide={layout === "wide"} />}
        compactVitals={<CompactVitals />}
        notice={<>{TableSetupPrompt && <PlayLoadBoundary marker="coc">{createElement(TableSetupPrompt)}</PlayLoadBoundary>}<DyingNotice /></>}
        aside={<AttributesPanel />}
        dock={CocRollDock}
      />
    </CocSheetsHost>
    </CocEditorHost>
  );
}

export interface CocPlayViewProps {
  system: LoadedSystem;
  /** The viewer owns the card: only the owner ends setup (完成建立). Default true. */
  ownsCharacter?: boolean;
}

/**
 * The CoC 7e sheet: the vitals on
 * top, 技能 first, and 戰鬥, 調查員, 背景 as lazy tabs. Taps roll or record; edit mode is the same
 * view where a tap opens the value's editor, loaded as its own chunk. Rendered by
 * TemplateRenderer inside its schema, data and roll contexts.
 */
export default function CocPlayView(props: CocPlayViewProps) {
  return (
    <PlayLoadBoundary marker="coc">
      <PlayViewBody {...props} />
    </PlayLoadBoundary>
  );
}

function PlayViewBody({ system, ownsCharacter = true }: CocPlayViewProps) {
  const locale = useLocale();
  const play = use(loadCocPlayMessages(locale));
  const messages = useMessages();
  const data = useSchemaData();
  const { schema, editable, setData, onChange, onBlur, formulaRuntime } = useSchemaStatic();
  const values = useRollData(data);
  const slug = editionOf(schema);

  const catalog = useMemo<PlayCatalog>(() => {
    const zh = getCoc7eFamilyMessages(slug, "zh-TW") as { skill?: Record<string, string>; sheet?: { skillCategory?: Record<string, string> } };
    const en = getCoc7eFamilyMessages(slug, "en") as typeof zh;
    return {
      slug,
      schema,
      mappings: system.mappings,
      gameData: system.gameData,
      defaultData: system.defaultData,
      // Legacy weapon rows resolve their catalog id against the family's catalog, as the desk's
      // Extreme follow-up does (roll-follow-ups/model.ts); the adapter chunk already holds it.
      weapons: getCoc7eFamilyData(slug).weapons,
      labels: {
        skill: { "zh-TW": zh.skill ?? {}, en: en.skill ?? {} },
        category: { "zh-TW": zh.sheet?.skillCategory ?? {}, en: en.sheet?.skillCategory ?? {} },
      },
    };
  }, [slug, schema, system]);
  const overrides = formulaRuntime?.derivedOverrides;
  const effectiveMov = values.mov;
  const model = useMemo(() => {
    const built = buildPlayModel(data, catalog, effectiveMov);
    const vitals = withMaxOverrides(built.vitals, overrides, data);
    return vitals === built.vitals ? built : { ...built, vitals };
  }, [data, catalog, effectiveMov, overrides]);

  const { canWrite, setField, update } = usePlayWrites({ editable, onChange, onBlur, setData });
  const context = useMemo<CocPlayContextValue>(
    () => ({ system, slug, schema, data, values, model, editable: canWrite, ownsCharacter, setField, update }),
    [system, slug, schema, data, values, model, canWrite, ownsCharacter, setField, update],
  );
  const merged = useMemo(() => ({ ...messages, ...play }), [messages, play]);

  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      <CocPlayContext.Provider value={context}>
        <PlayLayout />
      </CocPlayContext.Provider>
    </NextIntlClientProvider>
  );
}
