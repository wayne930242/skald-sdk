import { useMemo, useCallback } from "react";
import type { SkillItemData } from "@skald/types/schema";
import type { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import { resolveOccupationSkillSelections } from "../occupation-skill-matching";
import { claimFixedSkills, createSpecializationNameMatcher } from "../occupation-skill-selection";
import type { OccupationSkillsProps } from "./occupation-skills-types";
import type { ModalTranslator } from "./choice-label";

interface CharacterOccupationSkillsOptions {
  currentSkills: OccupationSkillsProps["currentSkills"];
  onCurrentSkillsChange: OccupationSkillsProps["onCurrentSkillsChange"];
  onSelectionChange: OccupationSkillsProps["onSelectionChange"];
  normalizedSelectedSkills: string[];
  fixedSkills: string[];
  lockedSkillIds: string[];
  skillsMaster: ReturnType<typeof useCoc7eFamilyData>["skillsMaster"];
  systemId: string;
  t: ModalTranslator;
}

export function useCharacterOccupationSkills({
  currentSkills,
  onCurrentSkillsChange,
  onSelectionChange,
  normalizedSelectedSkills,
  fixedSkills,
  lockedSkillIds,
  skillsMaster,
  systemId,
  t,
}: CharacterOccupationSkillsOptions) {
  // occupation modal: 直接從角色卡技能勾選
  const isCharacterSkillsMode =
    Array.isArray(currentSkills) && typeof onCurrentSkillsChange === "function";

  const resolvedSelectedSkills = useMemo(() => {
    if (!isCharacterSkillsMode || !currentSkills) return normalizedSelectedSkills;
    return resolveOccupationSkillSelections(
      normalizedSelectedSkills,
      currentSkills,
      systemId,
    );
  }, [isCharacterSkillsMode, currentSkills, normalizedSelectedSkills, systemId]);

  const fixedSet = useMemo(() => new Set(fixedSkills), [fixedSkills]);
  const selectedSet = useMemo(
    () => new Set(resolvedSelectedSkills),
    [resolvedSelectedSkills],
  );
  const lockedSet = useMemo(() => new Set(lockedSkillIds), [lockedSkillIds]);

  const characterAvailableSkills = useMemo(() => {
    if (!currentSkills) return skillsMaster.skills;
    const currentIds = new Set(currentSkills.map((skill) => skill.id));
    return skillsMaster.skills.filter((skill) => !currentIds.has(skill.id));
  }, [skillsMaster, currentSkills]);

  const fixedNameMatches = useMemo(
    () =>
      createSpecializationNameMatcher(currentSkills, (fixedId) => {
        try {
          return t(fixedId);
        } catch {
          return undefined;
        }
      }),
    [currentSkills, t],
  );

  const handleToggleCharacterSkill = useCallback(
    (skillId: string, checked: boolean) => {
      if (!isCharacterSkillsMode) return;
      const next = new Set(resolvedSelectedSkills);
      if (checked) {
        next.add(skillId);
      } else {
        if (lockedSet.has(skillId)) {
          return;
        }
        next.delete(skillId);
      }
      // Add back only fixed skills no selected row stands for; a claimed
      // fixed skill must not land on a phantom row.
      const { missing } = claimFixedSkills(
        fixedSkills,
        Array.from(next),
        fixedNameMatches,
      );
      missing.forEach((id) => next.add(id));
      onSelectionChange(Array.from(next));
    },
    [
      isCharacterSkillsMode,
      resolvedSelectedSkills,
      fixedSkills,
      fixedNameMatches,
      lockedSet,
      onSelectionChange,
    ],
  );

  const handleAddCharacterSkill = useCallback(
    (skill: SkillItemData) => {
      if (!isCharacterSkillsMode || !currentSkills || !onCurrentSkillsChange) {
        return;
      }
      const nextSkills = [...currentSkills, skill];
      onCurrentSkillsChange(nextSkills);
      onSelectionChange(Array.from(new Set([...resolvedSelectedSkills, skill.id])));
    },
    [
      isCharacterSkillsMode,
      currentSkills,
      onCurrentSkillsChange,
      resolvedSelectedSkills,
      onSelectionChange,
    ],
  );

  const handleRemoveCharacterSkill = useCallback(
    (skillId: string) => {
      if (!isCharacterSkillsMode || !currentSkills || !onCurrentSkillsChange) {
        return;
      }
      const targetSkill = currentSkills.find((skill) => skill.id === skillId);
      if (!targetSkill || targetSkill.isUserAdded !== true) {
        return;
      }
      const nextSkills = currentSkills.filter((skill) => skill.id !== skillId);
      onCurrentSkillsChange(nextSkills);
      onSelectionChange(resolvedSelectedSkills.filter((id) => id !== skillId));
    },
    [
      isCharacterSkillsMode,
      currentSkills,
      onCurrentSkillsChange,
      resolvedSelectedSkills,
      onSelectionChange,
    ],
  );

  const handleUpdateCharacterSpecializationName = useCallback(
    (skillId: string, specializationName: string) => {
      if (!isCharacterSkillsMode || !currentSkills || !onCurrentSkillsChange) {
        return;
      }
      const nextSkills = currentSkills.map((skill) =>
        skill.id === skillId ? { ...skill, specializationName } : skill,
      );
      onCurrentSkillsChange(nextSkills);
    },
    [isCharacterSkillsMode, currentSkills, onCurrentSkillsChange],
  );

  return {
    isCharacterSkillsMode,
    resolvedSelectedSkills,
    fixedNameMatches,
    fixedSet,
    selectedSet,
    lockedSet,
    characterAvailableSkills,
    handleToggleCharacterSkill,
    handleAddCharacterSkill,
    handleRemoveCharacterSkill,
    handleUpdateCharacterSpecializationName,
  };
}
