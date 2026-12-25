import { useCallback } from "react";
import type { EditorHandler } from "@skald/sheet-sdk/modules/sheet-schema";
import type { LoadedSystem } from "@skald/types/system";
import type { SkillItemData } from "@skald/types/schema";
import { recomputeDerivedSkillBases, supportsDerivedSkillBases, usesDerivedSkillBases } from "../../../domain/derived-skill-bases";
import { ERA_ALTERNATIVE_FLAGS } from "../../../domain/era-tables";
import type { SkillPointAllocation } from "@skald/system-coc7e/public/types";
import {
  ERA_TO_SKILL_MASTER_ID,
  SCHEMA_TO_MASTER_SKILL_ID,
  eraUsesOccupation,
  getEraSpecialConfig,
  calculateOccupationSkillPoints,
} from "../../../index";
import type { Coc7eFamilyData } from "@skald/system-coc7e/public/family-data";
import { getCoc7eFamilyMessages } from "@skald/system-coc7e/public/family-messages";
import { COC7E_FAMILY_SLUGS } from "@skald/types/system";

/** A skill's label in every family System and locale. */
function skillLabels(id: string): Set<string> {
  const labels = new Set<string>();
  for (const slug of COC7E_FAMILY_SLUGS) {
    for (const locale of ["zh-TW", "en"]) {
      const label = (getCoc7eFamilyMessages(slug, locale) as { skill?: Record<string, unknown> }).skill?.[id];
      if (typeof label === "string") labels.add(label.trim());
    }
  }
  return labels;
}

/**
 * The custom row that stands for a skill the new era brings: one named as the skill, such as
 * a skill a legacy sheet import put on a custom row before its era came back.
 */
function customRowFor(skills: SkillItemData[], id: string): number {
  if (!skills.some((row) => row.category === "custom")) return -1;
  const labels = skillLabels(id);
  return skills.findIndex(
    (row) => row.category === "custom" && typeof row.name === "string" && labels.has(row.name.trim()),
  );
}

export function useEraChangeHandler(
  setSelectedEra: (era: string) => void,
  skillsMaster: Coc7eFamilyData["skillsMaster"],
  skillMasterMap: Map<string, Coc7eFamilyData["skillsMaster"]["skills"][number]>,
  system?: LoadedSystem,
) {
  const onEraChange: EditorHandler = useCallback((data, setData) => {
    const era = data.era as string | undefined;
    if (era) {
      setSelectedEra(era);
    }

    const skillMasterEraId = era ? ERA_TO_SKILL_MASTER_ID[era] : undefined;
    const skills = data.skills as SkillItemData[] | undefined;
    let updatedSkills: SkillItemData[] | undefined;

    const followBases = system && usesDerivedSkillBases(data) && supportsDerivedSkillBases(system);
    if (skills && skillMasterEraId) {
      const existingMasterIds = new Set(
        skills.map((s) => SCHEMA_TO_MASTER_SKILL_ID[s.id] || s.id),
      );

      // 追蹤被專門技能涵蓋的父技能（避免重複添加）
      const excludedParentIds = new Set<string>();
      for (const skill of skills) {
        const skillId = skill.id;
        // 檢查是否為空白專門技能欄位（如 "fighting[1]"）
        const blankMatch = skillId.match(/^(.+)\[\d+\]$/);
        if (blankMatch) {
          excludedParentIds.add(blankMatch[1]);
        }
        // 檢查是否為特定專門技能（如 "fighting:brawl"）
        const masterSkillId = SCHEMA_TO_MASTER_SKILL_ID[skillId] || skillId;
        const skillDef = skillMasterMap.get(masterSkillId);
        if (skillDef?.parentSkill) {
          excludedParentIds.add(skillDef.parentSkill);
        }
      }

      updatedSkills = skills.map((skill) => {
        const masterSkillId = SCHEMA_TO_MASTER_SKILL_ID[skill.id] || skill.id;
        const skillDef = skillMasterMap.get(masterSkillId);
        const eraConfig = skillDef?.eras[skillMasterEraId];
        const isHidden = !eraConfig && skillMasterMap.has(masterSkillId);

        let newBaseValue = skill.baseValue;
        const keepsStoredBase =
          (skill as SkillItemData & { baseDerived?: boolean }).baseDerived === true;
        if (!isHidden && eraConfig && !keepsStoredBase) {
          newBaseValue =
            typeof eraConfig.baseValue === "number"
              ? eraConfig.baseValue
              : skill.baseValue;
        }

        // Keep the investment across this intermediate era rebase before applying the selected rule.
        const training = followBases && typeof skill.value === "number" && typeof skill.baseValue === "number" && typeof newBaseValue === "number"
          ? { value: skill.value + newBaseValue - skill.baseValue } : {};
        return { ...skill, ...training, baseValue: newBaseValue, hiddenByEra: isHidden };
      });

      const newDefaultSkills: SkillItemData[] = [];
      for (const skillDef of skillsMaster.skills) {
        const eraConfig = skillDef.eras[skillMasterEraId];
        if (eraConfig && eraConfig.availability === "default") {
          // 跳過已存在的技能
          if (existingMasterIds.has(skillDef.id)) continue;
          // 跳過被專門技能涵蓋的父技能
          if (excludedParentIds.has(skillDef.id)) continue;

          const baseValue =
            typeof eraConfig.baseValue === "number" ? eraConfig.baseValue : 1;
          // The era's row takes over a custom row of the same skill, keeping its value: never two rows.
          const custom = customRowFor(updatedSkills, skillDef.id);
          if (custom >= 0) {
            const { isUserAdded: _userAdded, ...row } = updatedSkills[custom] as SkillItemData & { isUserAdded?: boolean };
            updatedSkills[custom] = {
              ...row,
              id: skillDef.id,
              name: skillDef.id,
              baseValue,
              value: row.value ?? baseValue,
              category: skillDef.category,
              isSpecialization: skillDef.isSpecialization,
              canImprove: skillDef.canImprove,
              hiddenByEra: false,
            };
            continue;
          }
          newDefaultSkills.push({
            id: skillDef.id,
            name: skillDef.id,
            baseValue,
            value: baseValue,
            category: skillDef.category,
            isSpecialization: skillDef.isSpecialization,
            canImprove: skillDef.canImprove,
            hiddenByEra: false,
          });
        }
      }

      if (newDefaultSkills.length > 0) {
        updatedSkills = [...updatedSkills, ...newDefaultSkills];
      }
      if (followBases) {
        updatedSkills = recomputeDerivedSkillBases({ ...data, skills: updatedSkills }, system).skills as SkillItemData[];
      }
    }

    const newSkillPoints = {
      occupationTotal: 0,
      occupationUsed: 0,
      interestTotal: 0,
      interestUsed: 0,
      bonusTotal: 0,
      bonusUsed: 0,
    };

    if (updatedSkills) {
      // Exclude hidden skills and Dreamlands-only skills from point calculation
      const visibleSkills = updatedSkills.filter(
        (s) => !s.hiddenByEra && !s.isDreamlandsOnly,
      );
      visibleSkills.forEach((skill) => {
        const baseVal =
          typeof skill.baseValue === "number" ? skill.baseValue : 0;
        const value = skill.value ?? baseVal;
        const diff = value - baseVal;
        if (diff > 0) {
          newSkillPoints.interestUsed += diff;
        }
      });
    }

    const eraConfig = era ? getEraSpecialConfig(era) : null;
    const usesOccupation = era ? eraUsesOccupation(era) : true;

    let freeSkillPoints = 0;
    if (eraConfig && eraConfig.freeSkillPointsFormula) {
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
      freeSkillPoints = calculateOccupationSkillPoints(
        eraConfig.freeSkillPointsFormula,
        attributes,
      );
    }

    setData((prev) => ({
      ...prev,
      era: era || (prev.era as string) || "1920s",
      eraLabel: prev.eraLabel,
      occupation: usesOccupation ? "__custom__" : prev.occupation,
      occupationClass: usesOccupation ? "" : prev.occupationClass,
      skills: updatedSkills || prev.skills,
      ...(followBases ? { useDerivedSkillBases: true } : {}),
      skillPoints: {
        ...(prev.skillPoints as Record<string, number>),
        occupationTotal: 0,
        occupationUsed: newSkillPoints.occupationUsed,
        interestTotal: usesOccupation
          ? (prev.skillPoints as SkillPointAllocation)?.interestTotal || 0
          : freeSkillPoints,
        interestUsed: newSkillPoints.interestUsed,
      },
      occupationalSkills: usesOccupation ? [] : prev.occupationalSkills,
      skillAllocations: [],
      usesOccupation,
      ...Object.fromEntries(Object.entries(ERA_ALTERNATIVE_FLAGS).map(([alternative, flag]) =>
        [flag, eraConfig?.alternativeSystem === alternative])),
      eraConfig: eraConfig
        ? {
            useOccupation: eraConfig.useOccupation,
            alternativeSystem: eraConfig.alternativeSystem,
          }
        : null,
    }));
  }, [setSelectedEra, skillsMaster, skillMasterMap, system]);

  return onEraChange;
}
