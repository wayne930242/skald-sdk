"use client";

import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { use, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import type { LoadedSystem } from "@skald/types/system";
import { loadSheetPlayMessages } from "@skald/sheet-sdk/modules/character/ui/play/messages";
import { PlayShell, type PlayShellSpacing, type PlayShellTab } from "@skald/sheet-sdk/modules/character/ui/play/shell/play-shell";
import { useSchemaData, useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useRollData } from "@skald/sheet-sdk/modules/character/ui/renderer/roll-data-context";
import type { ReferenceContextValue } from "../use-reference-context";
import type { CharacterUpdater } from "../compendium-dialog";
import type { CompendiumStart } from "../compendium-rows";
import { DndEditorHost, EditSlot, PlayContext, usePlay, type LevelUpRequest, type PlayContextValue } from "./play-context";
import type { CharacterPatch } from "./play-model";
import { CompactVitals, VitalsBar } from "./vitals-bar";
import { AbilityGrid, SkillList } from "./abilities-panel";
import { PlayRollShortcuts } from "./roll-shortcuts";
import { CharacterTab } from "./character-tab";
import { ClassHeader } from "./class-header";
import { CombatTab, FeaturesTab, ItemsTab, SpellsTab } from "./lazy-tabs";
import { loadPlayMessages } from "./play-messages";
import { ZhFallbackNotice } from "../zh-fallback-notice";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

/** The few hundred milliseconds a tab takes the first time it opens. */
function TabLoading() {
  return <Skeleton className="h-40 rounded-xl bg-muted/40" aria-hidden="true" />;
}

/** 角色 comes first and opens by default: play is roleplay first, with combat equal to it. */
type Tab = "character" | "combat" | "skills" | "spells" | "features" | "items";

export interface DndPlayViewProps {
  system: LoadedSystem;
  reference: ReferenceContextValue;
  /** Opens a row's reference; `character` gives the request its level. */
  openReference: (row: Record<string, unknown>, character?: Record<string, unknown>) => void;
  /**
   * Opens the compendium with the sheet's write path, on `start`'s tab (the last tab when absent);
   * absent where the sheet cannot be changed.
   */
  openCompendium: ((update: CharacterUpdater, character?: Record<string, unknown>, start?: CompendiumStart) => void) | null;
  /** Opens the level-up helper with the sheet's write path (phase 2b §4.4); absent: no 升級. */
  openLevelUp?: ((request: LevelUpRequest) => void) | null;
}

/** Frame 05's measures: a wider left column, closer rows. */
const SPACING: PlayShellSpacing = {
  rows: "space-y-2",
  wideStickyBottom: "pb-3",
  columns: "grid-cols-[minmax(19rem,23rem)_minmax(0,1fr)]",
  columnGap: "gap-4",
};

/** The left column of a wide view; a phone's 技能 tab. */
function AbilitiesAndSkills() {
  return (
    <>
      <EditSlot part="abilities"><AbilityGrid /></EditSlot>
      <EditSlot part="skills"><SkillList /></EditSlot>
    </>
  );
}

function PlayLayout() {
  const t = useTranslations("play");
  const { values, editable } = usePlay();
  // The starting shop (plan-uat2 §3.5): a new character opens on 物品, whose tab opens the shop.
  const [initialTab] = useState<Tab>(() => (editable && values.startingShop === true ? "items" : "character"));
  // A phone has six tabs: 技能 holds the left column, and a wide view shows 戰鬥 in its place.
  const tabs = useMemo<PlayShellTab[]>(() => [
    { id: "character", label: t("tabs.character"), content: <CharacterTab /> },
    {
      id: "combat",
      label: t("tabs.combat"),
      content: (layout) => <PlayLoadBoundary marker="dnd" fallback={<TabLoading />}><CombatTab compact={layout === "compact"} /></PlayLoadBoundary>,
    },
    { id: "skills", label: t("tabs.skills"), content: <AbilitiesAndSkills />, layout: "compact", standIn: "combat", className: "space-y-3" },
    { id: "spells", label: t("tabs.spells"), content: <PlayLoadBoundary marker="dnd" fallback={<TabLoading />}><SpellsTab /></PlayLoadBoundary> },
    { id: "features", label: t("tabs.features"), content: <PlayLoadBoundary marker="dnd" fallback={<TabLoading />}><FeaturesTab /></PlayLoadBoundary> },
    {
      id: "items",
      label: t("tabs.items"),
      content: (
        <>
          <EditSlot part="items" />
          <PlayLoadBoundary marker="dnd" fallback={<TabLoading />}><ItemsTab /></PlayLoadBoundary>
        </>
      ),
      className: "space-y-3",
    },
  ] satisfies Array<PlayShellTab & { id: Tab }>, [t]);
  return (
    <PlayShell
      marker="dnd"
      tabs={tabs}
      initialTab={initialTab}
      tabsLabel={t("tabs.label")}
      tabStyle="content"
      spacing={SPACING}
      wideScrollTarget="tabs"
      banner={
        <>
          <EditSlot part="banner" />
          <ZhFallbackNotice />
          <ClassHeader />
          <PlayRollShortcuts />
        </>
      }
      vitals={() => <VitalsBar />}
      // An opaque bar (no content shows through the tabs), its vitals condensed once the page scrolls.
      phoneStrip={(condensed) => <CompactVitals condensed={condensed} />}
      aside={<AbilitiesAndSkills />}
    />
  );
}

/**
 * The D&D 2024 sheet in play (direction B, frames 05–08): the vitals stay on top, abilities and
 * skills in the left column (a tab on a phone), the rest in tabs. Taps roll or record what was
 * spent, and the lists take everyday edits (plan-uat2 §3.2). Edit mode is the same layout with the
 * structural fields unlocked (`EditSlot`, §3.1). Rendered by TemplateRenderer inside its schema,
 * data and roll contexts.
 */
export function DndPlayView(props: DndPlayViewProps) {
  return (
    <PlayLoadBoundary marker="dnd" fallback={null}>
      <PlayViewBody {...props} />
    </PlayLoadBoundary>
  );
}

function PlayViewBody({ system, reference, openReference, openCompendium, openLevelUp = null }: DndPlayViewProps) {
  const locale = useLocale();
  // Both catalogs load at once: the view's own labels and the shared play shell's.
  const ownMessages = loadPlayMessages(locale);
  const shellMessages = loadSheetPlayMessages(locale);
  const play = use(ownMessages);
  const sheetPlay = use(shellMessages);
  const messages = useMessages();
  const data = useSchemaData();
  const { schema, editable, setData, onBlur } = useSchemaStatic();
  const values = useRollData(data);

  const canWrite = editable && !!setData;
  const write = useCallback(
    (patch: CharacterPatch) => {
      if (!canWrite || !setData) return;
      setData((previous) => ({ ...previous, ...patch }));
      onBlur?.();
    },
    [canWrite, setData, onBlur],
  );
  const update = useMemo<PlayContextValue["update"]>(
    () =>
      canWrite && setData
        ? (updater) => {
            setData(updater);
            onBlur?.();
          }
        : null,
    [canWrite, setData, onBlur],
  );

  // The helper reads the stored data when it plans and applies, not the data of the render that opened it.
  const latest = useRef(data);
  useLayoutEffect(() => {
    latest.current = data;
  });
  const levelUp = useMemo<PlayContextValue["openLevelUp"]>(
    () =>
      openLevelUp && update
        ? (recalc) =>
            openLevelUp({
              update,
              current: () => latest.current,
              recalc,
              openCompendium: openCompendium ? (start) => openCompendium(update, latest.current, start) : null,
            })
        : null,
    [openLevelUp, update, openCompendium],
  );

  const context = useMemo<PlayContextValue>(
    () => ({
      values,
      data,
      editable: canWrite,
      write,
      update,
      reference,
      openReference: (row) => openReference(row, data),
      openCompendium: openCompendium && update ? (start) => openCompendium(update, data, start) : null,
      openLevelUp: levelUp,
      system,
      schema,
    }),
    [values, data, canWrite, write, update, reference, openReference, openCompendium, levelUp, system, schema],
  );

  const merged = useMemo(
    () => ({ ...messages, ...sheetPlay, play }),
    [messages, sheetPlay, play],
  );

  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      <PlayContext.Provider value={context}>
        <DndEditorHost>
          <PlayLayout />
        </DndEditorHost>
      </PlayContext.Provider>
    </NextIntlClientProvider>
  );
}
