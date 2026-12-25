import { useCallback } from "react";
import type { useTranslations } from "next-intl";
import type { EditorHandler } from "@skald/sheet-sdk/modules/sheet-schema";
import type { SkillPointAllocation, UseCoC7eHandlersOptions } from "@skald/system-coc7e/public/types";
import {
  normalizeCoc7eSkillIds,
  calculateOccupationSkillPoints,
  calculateInterestSkillPoints,
} from "../../../index";
import { LIFE_EVENT_ERAS } from "../../../domain/era-tables";
import { getParsedOccupationForEra } from "@skald/system-coc7e/data-access/helpers";
import { assetsInfoFor } from "@skald/system-coc7e/data-access/assets-info";
import type { Coc7eFamilyData } from "@skald/system-coc7e/public/family-data";
import { customOccupationFormulaSource } from "../../../domain/occupation-formula";

export function useOccupationHandlers(
  family: Coc7eFamilyData,
  t: ReturnType<typeof useTranslations<"creditRating">>,
  { onOpenOccupationSkillsModal, onOpenLifeEventModal }: UseCoC7eHandlersOptions,
) {
  const calculateCustomOccupationTotal = useCallback(
    (data: Record<string, unknown>): number => {
      const attributes = {
        str: data.str as { value: number },
        con: data.con as { value: number },
        siz: data.siz as { value: number },
        dex: data.dex as { value: number },
        app: data.app as { value: number },
        int: data.int as { value: number },
        pow: data.pow as { value: number },
        edu: data.edu as { value: number },
      };
      const formula = customOccupationFormulaSource(data.customOccupationFormula);

      return calculateOccupationSkillPoints(formula, attributes);
    },
    [],
  );

  const onOccupationChange: EditorHandler = useCallback((data, setData) => {
    const occupationName = data.occupation as string | undefined;
    const parsedOcc = occupationName
      ? getParsedOccupationForEra(occupationName, (data.era as string | undefined) || "1920s", family.slug)
      : null;
    const useCustomFormula = !occupationName || occupationName === "__custom__";
    const attributes = {
      str: data.str as { value: number },
      con: data.con as { value: number },
      siz: data.siz as { value: number },
      dex: data.dex as { value: number },
      app: data.app as { value: number },
      int: data.int as { value: number },
      pow: data.pow as { value: number },
      edu: data.edu as { value: number },
    };
    const occupationTotal = useCustomFormula
      ? calculateCustomOccupationTotal(data)
      : parsedOcc
        ? calculateOccupationSkillPoints(parsedOcc.skillPointFormula, attributes)
        : 0;
    const interestTotal = calculateInterestSkillPoints(attributes);
    const fixedSkills = useCustomFormula
      ? ["credit_rating"]
      : normalizeCoc7eSkillIds(parsedOcc?.skills?.fixed || [], family.slug);

    setData((prev) => ({
      ...prev,
      occupationClass: useCustomFormula ? prev.occupationClass : parsedOcc?.class || "",
      skillPoints: {
        occupationTotal,
        occupationUsed: 0,
        interestTotal,
        interestUsed: 0,
        bonusTotal: 0,
        bonusUsed: 0,
      } as SkillPointAllocation,
      occupationalSkills: fixedSkills,
      skillAllocations: [],
    }));
  }, [calculateCustomOccupationTotal, family]);

  const onCustomOccupationFormulaChange: EditorHandler = useCallback(
    (data, setData) => {
      const occupationName = data.occupation as string | undefined;
      if (occupationName && occupationName !== "__custom__") return;
      const rawFormula = (data.customOccupationFormula ||
        {}) as Record<string, unknown>;
      const useSecondaryAttribute = Boolean(rawFormula.useSecondaryAttribute);
      const primaryMultiplierValue = Number(rawFormula.primaryMultiplier || 0);
      const secondaryMultiplierValue = Number(rawFormula.secondaryMultiplier || 0);
      const normalizedFormula = {
        primaryAttribute: (rawFormula.primaryAttribute as string) || "edu",
        primaryMultiplier: useSecondaryAttribute
          ? primaryMultiplierValue === 4 || primaryMultiplierValue <= 0
            ? 2
            : primaryMultiplierValue
          : primaryMultiplierValue > 0
            ? primaryMultiplierValue
            : 4,
        useSecondaryAttribute,
        secondaryAttribute: (rawFormula.secondaryAttribute as string) || "int",
        secondaryMultiplier: useSecondaryAttribute
          ? secondaryMultiplierValue > 0
            ? secondaryMultiplierValue
            : 2
          : 2,
      };
      const occupationTotal = calculateCustomOccupationTotal({
        ...data,
        customOccupationFormula: normalizedFormula,
      });
      setData((prev) => ({
        ...prev,
        customOccupationFormula: normalizedFormula,
        skillPoints: {
          ...((prev.skillPoints as SkillPointAllocation) || {
            occupationTotal: 0,
            occupationUsed: 0,
            interestTotal: 0,
            interestUsed: 0,
            bonusTotal: 0,
            bonusUsed: 0,
          }),
          occupationTotal,
        },
      }));
    },
    [calculateCustomOccupationTotal],
  );

  const openOccupationSkillsModal: EditorHandler = useCallback(
    (data, setData) => {
      onOpenOccupationSkillsModal?.(data, setData);
    },
    [onOpenOccupationSkillsModal],
  );

  const openLifeEventModal: EditorHandler = useCallback(
    (data, setData) => {
      if (!LIFE_EVENT_ERAS.has(String(data.era))) return;
      onOpenLifeEventModal?.(data, setData);
    },
    [onOpenLifeEventModal],
  );

  // ============================================================================
  // Handlers: Assets
  // ============================================================================

  const handleCalculateAssets: EditorHandler = useCallback(
    (data, setData) => {
      const assetsInfo = assetsInfoFor(data, family.slug, (key) => t(key));
      setData((prev) => ({ ...prev, assetsInfo }));
    },
    [t, family],
  );

  // ============================================================================
  // Handlers: Reset
  // ============================================================================

  const resetCharacter: EditorHandler = useCallback((_data, setData) => {
    setData((prev) => ({
      ...prev,
      occupation: "__custom__",
      occupationClass: "",
      skillPoints: {
        occupationTotal: 0,
        occupationUsed: 0,
        interestTotal: 0,
        interestUsed: 0,
        bonusTotal: 0,
        bonusUsed: 0,
      },
      occupationalSkills: [],
      skillAllocations: [],
    }));
  }, []);

  return {
    onOccupationChange,
    onCustomOccupationFormulaChange,
    openOccupationSkillsModal,
    openLifeEventModal,
    handleCalculateAssets,
    resetCharacter,
  };
}
