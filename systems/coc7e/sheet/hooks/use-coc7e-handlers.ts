/**
 * The TypeScript handlers of the CoC sheet's template actions, and the option lists its selects
 * read. New actions belong in the schema's action DSL; these serve the ones not moved to it.
 */

"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import type { LoadedSystem } from "@skald/types/system";
import type { EditorHandler, EditorHandlers, OptionSource } from "@skald/sheet-sdk/modules/sheet-schema";
import type { SelectOption, SkillItemData } from "@skald/types/schema";
import { evaluateFormulaSource } from "@skald/formula";
import { getCoc7eFamilyData } from "@skald/system-coc7e/public/family-data";
import type { ParsedOccupation, EraSpecialConfig, UseCoC7eHandlersOptions } from "@skald/system-coc7e/public/types";
import {
  ERAS,
  ERA_SPECIAL_CONFIG,
  isOccupationOfEra,
  eraUsesOccupation,
  getEraSpecialConfig,
  buildFormulaContext,
  setValueByPath,
} from "../../index";
import { useOptionalHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { cocCardLocalePort } from "../host-ports";
import { useOccupationHandlers } from "./editor-handlers/use-occupation-handlers";
import { useEraChangeHandler } from "./editor-handlers/use-era-change-handler";
import { usePulpHandlers } from "./editor-handlers/use-pulp-handlers";
import { useExperiencePackageHandlers } from "./editor-handlers/use-experience-package-handlers";
import { useRollHandlers } from "./editor-handlers/use-roll-handlers";
import { useAgeAdjustmentHandlers } from "./editor-handlers/use-age-adjustment-handlers";

const subscribeNothing = () => () => {};

interface UseCoC7eHandlersReturn {
  handlers: EditorHandlers;
  optionSources: OptionSource;
  selectedEra: string;
  setSelectedEra: (era: string) => void;
  selectedOccupation: ParsedOccupation | null;
  eraUsesOccupation: boolean;
  eraConfig: EraSpecialConfig | null;
}

// ============================================================================
// Hook
// ============================================================================

export function useCoC7eHandlers(
  options: UseCoC7eHandlersOptions = {},
  system?: LoadedSystem,
): UseCoC7eHandlersReturn {
  const { systemId, initialEra, onOpenDiceRollDialog } = options;

  // Game data of the CoC 7e family System this sheet belongs to. The entry is a
  // module constant per System, so it is stable across renders.
  const family = getCoc7eFamilyData(systemId);
  const skillsMaster = family.skillsMaster;
  const skillMasterMap = useMemo(
    () => new Map(skillsMaster.skills.map((skill) => [skill.id, skill])),
    [skillsMaster],
  );

  const t = useTranslations("creditRating");
  const locale = useLocale();
  const cardLocale = useOptionalHostPort(cocCardLocalePort);
  const setLocale = useSyncExternalStore(
    cardLocale?.subscribe ?? subscribeNothing,
    () => cardLocale?.get(family.slug),
    () => undefined,
  );
  const [selectedEra, setSelectedEra] = useState(initialEra || "1920s");
  useEffect(() => {
    if (initialEra) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedEra(initialEra);
    }
  }, [initialEra]);
  const effectiveCardLocale = setLocale || locale;
  const isEnglishCardLanguage = effectiveCardLocale === "en";

  const humanizeOccupationId = useCallback((occupationId: string): string => {
    const raw = occupationId.split(":")[1] || occupationId;
    const words = raw
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
  }, []);

  // ============================================================================
  // Options
  // ============================================================================

  const occupationOptions = useMemo((): SelectOption[] => {
    // 職業 ID 的格式為 "era:occupationName"，只列出符合目前時代的職業
    const builtInOptions = family.occupations
      .filter((occ) => isOccupationOfEra(occ.id, selectedEra))
      .map((occ) => ({
        value: occ.name,
        label: isEnglishCardLanguage ? humanizeOccupationId(occ.id) : occ.name,
      }));
    return [
      { value: "__custom__", label: "{{i18n:field.customOccupation}}" },
      ...builtInOptions,
    ];
  }, [family, selectedEra, isEnglishCardLanguage, humanizeOccupationId]);

  const archetypeOptions = useMemo((): SelectOption[] => {
    return family.archetypes.map((arch) => ({
      value: arch.id,
      label: arch.name,
    }));
  }, [family]);

  const talents = family.talents;

  const experiencePackages = family.experiencePackages;

  const generalPackageOptions = useMemo((): SelectOption[] => {
    return experiencePackages.generalPackages.map((pkg) => ({
      value: pkg.id,
      label: pkg.name,
    }));
  }, [experiencePackages]);

  const agentTypeOptions = useMemo((): SelectOption[] => {
    return experiencePackages.agentTypes.map((pkg) => ({
      value: pkg.id,
      label: pkg.name,
    }));
  }, [experiencePackages]);

  const coreCharOptionsAll: SelectOption[] = useMemo(
    () => [
      { value: "STR", label: "STR" },
      { value: "CON", label: "CON" },
      { value: "SIZ", label: "SIZ" },
      { value: "DEX", label: "DEX" },
      { value: "APP", label: "APP" },
      { value: "INT", label: "INT" },
      { value: "POW", label: "POW" },
      { value: "EDU", label: "EDU" },
    ],
    [],
  );

  const attributeOptions: SelectOption[] = useMemo(
    () => [
      { value: "str", label: "{{i18n:attr.STR}}" },
      { value: "con", label: "{{i18n:attr.CON}}" },
      { value: "siz", label: "{{i18n:attr.SIZ}}" },
      { value: "dex", label: "{{i18n:attr.DEX}}" },
      { value: "app", label: "{{i18n:attr.APP}}" },
      { value: "int", label: "{{i18n:attr.INT}}" },
      { value: "pow", label: "{{i18n:attr.POW}}" },
      { value: "edu", label: "{{i18n:attr.EDU}}" },
    ],
    [],
  );

  const {
    onOccupationChange,
    onCustomOccupationFormulaChange,
    openOccupationSkillsModal,
    openLifeEventModal,
    handleCalculateAssets,
    resetCharacter,
  } = useOccupationHandlers(family, t, options);
  const onEraChange = useEraChangeHandler(setSelectedEra, skillsMaster, skillMasterMap, system);
  const {
    onPulpHpChange,
    onPowChange,
    onUseArchetypeChange,
    onArchetypeChange,
    onCoreCharChoiceChange,
    openArchetypeSkillsModal,
    openTalentsModal,
  } = usePulpHandlers(family, options);
  const {
    onGeneralPackageChange,
    onAgentTypeChange,
    openGeneralPackageSkillsModal,
    openAgentTypeSkillsModal,
  } = useExperiencePackageHandlers(family, options);
  const {
    rollSingleAttribute,
    rollAllAttributesHandler,
    performSkillCheckHandler,
  } = useRollHandlers(onOpenDiceRollDialog);

  // 幻夢境規則變更處理
  // 技能來源統一由 SkillListRenderer 從 skills-master.json 讀取
  // 這裡只處理已存儲的 skills，更新 hiddenByEra 標記
  const onDreamlandsChange: EditorHandler = useCallback((data, setData) => {
    const ruleVariants = data.ruleVariants as
      | { dreamlands?: boolean }
      | undefined;
    const isDreamlandsEnabled = ruleVariants?.dreamlands ?? false;

    setData((prev) => {
      const prevSkills = prev.skills as SkillItemData[] | undefined;

      // 如果 skills 尚未被存儲過，不需要處理
      // SkillListRenderer 會根據 ruleVariants.dreamlands 動態顯示幻夢境技能
      if (!prevSkills) {
        return prev;
      }

      // 只更新已存儲技能的 hiddenByEra 標記
      const updatedSkills = prevSkills.map((skill) => {
        if (skill.isDreamlandsOnly) {
          return { ...skill, hiddenByEra: !isDreamlandsEnabled };
        }
        return skill;
      });

      return { ...prev, skills: updatedSkills };
    });
  }, []);

  const {
    onAgeChange,
    openAgeAdjustmentModal,
  } = useAgeAdjustmentHandlers(options, system);

  const recalculate: EditorHandler = useCallback((data, setData) => {
    const computed = family.computed;
    if (!computed) return;

    const context = buildFormulaContext(data);
    let updatedData = { ...data };

    for (const [path, config] of Object.entries(computed)) {
      const { formula } = config;
      if (!formula) continue;

      const evaluated = evaluateFormulaSource({
        formulaId: `coc7e.recalculate.${path}`,
        source: formula,
        resultType: "number",
        character: context,
      });
      if (evaluated.status === "error") {
        console.error("Failed to recalculate built-in formula", evaluated.error);
        continue;
      }
      const result = evaluated.value;
      if (typeof result !== "number") continue;

      updatedData = setValueByPath(updatedData, path, result);

      if (path.endsWith(".start")) {
        const basePath = path.replace(".start", "");
        const currentPath = `${basePath}.current`;
        const resourceData = data[basePath] as
          | { current: number; start?: number }
          | undefined;

        if (resourceData && resourceData.current === resourceData.start) {
          updatedData = setValueByPath(updatedData, currentPath, result);
        }
      }

      if (path.endsWith(".max")) {
        const basePath = path.replace(".max", "");
        const currentPath = `${basePath}.current`;
        const resourceData = data[basePath] as
          | { current: number; max: number }
          | undefined;

        if (resourceData && resourceData.current === resourceData.max) {
          updatedData = setValueByPath(updatedData, currentPath, result);
        }
      }
    }

    setData(updatedData);
  }, [family]);

  const handlers: EditorHandlers = useMemo(
    () => ({
      onOccupationChange,
      onCustomOccupationFormulaChange,
      openOccupationSkillsModal,
      openLifeEventModal,
      calculateAssets: handleCalculateAssets,
      resetCharacter,
      onEraChange,
      onPulpHpChange,
      onPowChange,
      onDreamlandsChange,
      onUseArchetypeChange,
      onArchetypeChange,
      onCoreCharChoiceChange,
      openArchetypeSkillsModal,
      openTalentsModal,
      onGeneralPackageChange,
      onAgentTypeChange,
      openGeneralPackageSkillsModal,
      openAgentTypeSkillsModal,
      recalculate,
      rollSingleAttribute,
      rollAllAttributes: rollAllAttributesHandler,
      performSkillCheck: performSkillCheckHandler,
      onAgeChange,
      openAgeAdjustmentModal,
    }),
    [
      onOccupationChange,
      onCustomOccupationFormulaChange,
      openOccupationSkillsModal,
      openLifeEventModal,
      handleCalculateAssets,
      onPulpHpChange,
      onPowChange,
      onDreamlandsChange,
      onUseArchetypeChange,
      onArchetypeChange,
      onCoreCharChoiceChange,
      openArchetypeSkillsModal,
      openTalentsModal,
      onGeneralPackageChange,
      onAgentTypeChange,
      openGeneralPackageSkillsModal,
      openAgentTypeSkillsModal,
      recalculate,
      resetCharacter,
      onEraChange,
      rollSingleAttribute,
      rollAllAttributesHandler,
      performSkillCheckHandler,
      onAgeChange,
      openAgeAdjustmentModal,
    ],
  );

  // ============================================================================
  // Option Sources
  // ============================================================================

  const optionSources = useMemo(
    () => ({
      eras: ERAS,
      occupations: occupationOptions,
      archetypes: archetypeOptions,
      coreCharOptions: coreCharOptionsAll,
      talents: talents.talents,
      talentCategories: talents.categories,
      attributeOptions,
      generalPackages: generalPackageOptions,
      agentTypes: agentTypeOptions,
      eraConfigs: ERA_SPECIAL_CONFIG,
    }),
    [
      occupationOptions,
      archetypeOptions,
      coreCharOptionsAll,
      talents,
      attributeOptions,
      generalPackageOptions,
      agentTypeOptions,
    ],
  );

  // ============================================================================
  // Return
  // ============================================================================

  const currentEraUsesOccupation = eraUsesOccupation(selectedEra);
  const currentEraConfig = getEraSpecialConfig(selectedEra);

  return {
    handlers,
    optionSources,
    selectedEra,
    setSelectedEra,
    selectedOccupation: null,
    eraUsesOccupation: currentEraUsesOccupation,
    eraConfig: currentEraConfig,
  };
}
