"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";
import { useCoC7eHandlers } from "./hooks/use-coc7e-handlers";
import type {
  TalentsData,
  ExperiencePackagesData,
  AgeAdjustmentConfig,
} from "@skald/system-coc7e/public/types";
import type { SheetAdapterInput, SheetAdapterOutput } from "@skald/sheet-sdk/modules/character/ui/sheet-host/sheet-adapter-resolution";
import { supportsPlayView } from "@skald/sheet-sdk/modules/character/ui/play/shell/supports-play-view";
import { useOccupationDialog } from "./adapter/use-occupation-dialog";
import { useLifeEventDialog } from "./adapter/use-life-event-dialog";
import { usePulpDialogs } from "./adapter/use-pulp-dialogs";
import { useExperiencePackageDialogs } from "./adapter/use-experience-package-dialogs";
import { useCharacterCreationDialogs } from "./adapter/use-character-creation-dialogs";
import { loadCocPlayMessages } from "./play/play-messages";
import CocPlayView from "./play/play-view";
import { hostEditionParts } from "./play/host-edition";
import { editionOf } from "../domain/play/edition-of";
import { COC_APP_KEPT } from "./app-kept";
import type { StoredWordsLoader } from "@skald/sheet-sdk/modules/systems/ui/stored-words";

/** Loaded only when a field has to be named outside the sheet. */
const loadStoredWords: StoredWordsLoader = async (input) => (await import("./stored-words")).loadCocStoredWords(input);

/** Fields the play view reads; a template without them keeps its own layout. */
const PLAY_VIEW_FIELDS = ["hp", "san", "mp", "luck_track", "skills", "weapons"] as const;

/**
 * CoC 7e 的角色卡 adapter：TS handlers、額外選項，以及它們開啟的 modal。
 * modal 的狀態與開啟邏輯原樣來自舊的 coc7e-character-sheet.tsx；
 * 渲染的 dialogs 由宿主放在角色卡旁邊（同一個 SystemProvider 之下）。
 */
export function useCoC7eSheetAdapter({
  system,
  initialData,
  ownsCharacter = true,
}: SheetAdapterInput): SheetAdapterOutput {
  const talentsData = system.gameData.talents as TalentsData;
  const experiencePackagesData = system.gameData
    .experiencePackages as ExperiencePackagesData;
  const ageBracketsData = system.gameData.ageBrackets as
    | AgeAdjustmentConfig
    | undefined;

  const occupation = useOccupationDialog(system);
  const lifeEvent = useLifeEventDialog(system);
  const pulp = usePulpDialogs(talentsData);
  const experience = useExperiencePackageDialogs(experiencePackagesData);
  const creation = useCharacterCreationDialogs();

  const effectiveDefaultData = initialData || system.defaultData;

  // The play view is the built-in templates' presentation: a fork or user template keeps
  // its own layout (its added fields would not show in play), as D&D does.
  const playable = useMemo(() => supportsPlayView(system, { fields: PLAY_VIEW_FIELDS }), [system]);
  // Start the play labels with the sheet: the view mounts once the data is in.
  const locale = useLocale();
  if (playable) void loadCocPlayMessages(locale).catch(() => {});

  const { handlers, optionSources } = useCoC7eHandlers({
    systemId: editionOf(system.schema),
    initialEra: (effectiveDefaultData?.era as string | undefined) || "1920s",
    onOpenOccupationSkillsModal: occupation.handleOpenOccupationSkillsModal,
    onOpenLifeEventModal: lifeEvent.handleOpenLifeEventModal,
    onOpenTalentsModal: pulp.handleOpenTalentsModal,
    onOpenArchetypeSkillsModal: pulp.handleOpenArchetypeSkillsModal,
    onOpenGeneralPackageSkillsModal: experience.handleOpenGeneralPackageSkillsModal,
    onOpenAgentTypeSkillsModal: experience.handleOpenAgentTypeSkillsModal,
    onOpenDiceRollDialog: creation.handleOpenDiceRollDialog,
    onOpenAgeAdjustmentModal: creation.handleOpenAgeAdjustmentModal,
    ageBrackets: ageBracketsData,
  }, system);

  const enhancedOptionSources = useMemo(
    () => ({ ...optionSources, ...hostEditionParts?.optionSources(system.gameData) }),
    [optionSources, system.gameData],
  );

  const dialogs = (
    <>
      {occupation.dialog}
      {lifeEvent.dialog}
      {pulp.talentsDialog}
      {pulp.archetypeSkillsDialog}
      {experience.generalPackageSkillsDialog}
      {experience.agentTypeSkillsDialog}
      {creation.diceRollDialog}
      {creation.ageAdjustmentDialog}
    </>
  );

  return {
    handlers,
    optionSources: enhancedOptionSources,
    defaultData: effectiveDefaultData,
    dialogs,
    loadStoredWords,
    appKept: COC_APP_KEPT,
    // The adapter is the CoC runtime chunk (LAZY_SYSTEM_PLUGIN_RUNTIME_UI): the shell and 技能 ride
    // it, the other tabs and the play labels load on demand.
    playView: playable ? <CocPlayView system={system} ownsCharacter={ownsCharacter} /> : undefined,
    // One layout for play and edit: edit mode shows the structural fields in it.
    ...(playable ? { playViewModes: "both" as const } : {}),
  };
}
