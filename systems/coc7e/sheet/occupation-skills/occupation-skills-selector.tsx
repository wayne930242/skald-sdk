"use client";

import { useState, useMemo, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import { normalizeCoc7eSkillIds } from "@skald/system-coc7e/public/skill-id-normalization";
import { getAllowedSkillIds } from "../occupation-skill-selection";
import { SkillBadge } from "./skill-badge";
import { ChoiceSelector } from "./choice-selector";
import { PersonalSkillsSelector } from "./personal-skills-selector";
import { CharacterOccupationSkills } from "./character-occupation-skills";
import { useCharacterOccupationSkills } from "./use-character-occupation-skills";
import { useOccupationSkillWarnings } from "./use-occupation-skill-warnings";
import type { OccupationSkillsDef, OccupationSkillsProps } from "./occupation-skills-types";

export function OccupationSkillsSelector({
  occupationSkills,
  selectedSkills,
  lockedSkillIds = [],
  onSelectionChange,
  era = "1920s",
  editable: _editable = true,
  currentSkills,
  onCurrentSkillsChange,
}: OccupationSkillsProps) {
  const t = useTranslations("skill");
  const tModal = useTranslations("occupationSkillsModal");
  const family = useCoc7eFamilyData();
  const skillsMaster = family.skillsMaster;
  const systemId = family.slug;
  const normalizedOccupationSkills = useMemo<OccupationSkillsDef>(() => {
    return {
      ...occupationSkills,
      fixed: normalizeCoc7eSkillIds(occupationSkills.fixed || [], systemId),
      choices: (occupationSkills.choices || []).map((choice) => {
        if (!choice.options) return choice;
        return {
          ...choice,
          options: normalizeCoc7eSkillIds(choice.options, systemId),
        };
      }),
    };
  }, [occupationSkills, systemId]);

  const normalizedSelectedSkills = useMemo(
    () => [...new Set(selectedSkills)],
    [selectedSkills],
  );

  // 固定技能 - wrap in useMemo to stabilize reference
  const fixedSkills = useMemo(
    () => normalizedOccupationSkills.fixed || [],
    [normalizedOccupationSkills.fixed],
  );

  // 計算各選擇項的已選技能
  const [choiceSelections, setChoiceSelections] = useState<
    Record<number, string[]>
  >(() => {
    // 從 selectedSkills 初始化
    const selections: Record<number, string[]> = {};
    const remaining = normalizedSelectedSkills.filter(
      (s) => !fixedSkills.includes(s),
    );
    const usedSkills = new Set<string>();

    normalizedOccupationSkills.choices?.forEach((choice, index) => {
      const allowedIds = getAllowedSkillIds(choice, family);
      const matched = remaining.filter(
        (s) => allowedIds.includes(s) && !usedSkills.has(s),
      );
      selections[index] = matched.slice(0, choice.count);
      matched.slice(0, choice.count).forEach((s) => usedSkills.add(s));
    });

    return selections;
  });

  const [personalSelections, setPersonalSelections] = useState<string[]>(() => {
    // 從 selectedSkills 初始化
    const allChoiceSkills = Object.values(choiceSelections).flat();
    return normalizedSelectedSkills.filter(
      (s) => !fixedSkills.includes(s) && !allChoiceSkills.includes(s),
    );
  });

  // 所有已選擇的技能（用於過濾）
  const allSelectedSkills = useMemo(() => {
    const choiceSkills = Object.values(choiceSelections).flat();
    return [...fixedSkills, ...choiceSkills, ...personalSelections];
  }, [fixedSkills, choiceSelections, personalSelections]);

  // 更新回調
  const updateSelection = useCallback(
    (newChoices: Record<number, string[]>, newPersonal: string[]) => {
      const choiceSkills = Object.values(newChoices).flat();
      const all = [...fixedSkills, ...choiceSkills, ...newPersonal];
      onSelectionChange(all);
    },
    [fixedSkills, onSelectionChange],
  );

  // 處理選擇項變更
  const handleChoiceSelect = useCallback(
    (choiceIndex: number, skillId: string) => {
      setChoiceSelections((prev) => {
        const current = prev[choiceIndex] || [];
        const newSelections = {
          ...prev,
          [choiceIndex]: [...current, skillId],
        };
        updateSelection(newSelections, personalSelections);
        return newSelections;
      });
    },
    [personalSelections, updateSelection],
  );

  const handleChoiceDeselect = useCallback(
    (choiceIndex: number, skillId: string) => {
      setChoiceSelections((prev) => {
        const current = prev[choiceIndex] || [];
        const newSelections = {
          ...prev,
          [choiceIndex]: current.filter((id) => id !== skillId),
        };
        updateSelection(newSelections, personalSelections);
        return newSelections;
      });
    },
    [personalSelections, updateSelection],
  );

  // 處理個人專長變更
  const handlePersonalSelect = useCallback(
    (skillId: string) => {
      setPersonalSelections((prev) => {
        const newPersonal = [...prev, skillId];
        updateSelection(choiceSelections, newPersonal);
        return newPersonal;
      });
    },
    [choiceSelections, updateSelection],
  );

  const handlePersonalDeselect = useCallback(
    (skillId: string) => {
      setPersonalSelections((prev) => {
        const newPersonal = prev.filter((id) => id !== skillId);
        updateSelection(choiceSelections, newPersonal);
        return newPersonal;
      });
    },
    [choiceSelections, updateSelection],
  );

  const characterSkills = useCharacterOccupationSkills({
    currentSkills,
    onCurrentSkillsChange,
    onSelectionChange,
    normalizedSelectedSkills,
    fixedSkills,
    lockedSkillIds,
    skillsMaster,
    systemId,
    t,
  });
  const { isCharacterSkillsMode, resolvedSelectedSkills, fixedNameMatches } = characterSkills;
  const warningBlock = useOccupationSkillWarnings({
    isCharacterSkillsMode,
    resolvedSelectedSkills,
    allSelectedSkills,
    fixedNameMatches,
    fixedSkills,
    normalizedOccupationSkills,
    family,
    t,
    tModal,
    systemId,
  });

  if (isCharacterSkillsMode && currentSkills) {
    return (
      <CharacterOccupationSkills
        currentSkills={currentSkills}
        skillsMaster={skillsMaster}
        era={era}
        warningBlock={warningBlock}
        t={t}
        tModal={tModal}
        {...characterSkills}
      />
    );
  }

  if (!occupationSkills) {
    return (
      <div className="text-sm text-muted-foreground p-4 border rounded-lg bg-muted">
        {tModal("selectOccupationFirst")}
      </div>
    );
  }

  if (
    !fixedSkills.length &&
    !normalizedOccupationSkills.choices?.length &&
    !normalizedOccupationSkills.personal
  ) {
    return (
      <div className="text-sm text-warning p-4 border border-warning/30 rounded-lg bg-warning/10">
        {tModal("skillsNotParsed")}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {warningBlock}
      {/* 固定技能 */}
      {fixedSkills.length > 0 && (
        <div className="border rounded-lg p-3 bg-badge-fixed-bg/50">
          <div className="text-sm font-medium text-badge-fixed-foreground mb-2">
            {tModal("fixedSkills")}
          </div>
          <div className="flex flex-wrap gap-2">
            {fixedSkills.map((skillId) => (
              <SkillBadge key={skillId} skillId={skillId} isFixed />
            ))}
          </div>
        </div>
      )}

      {/* 選擇項 */}
      {normalizedOccupationSkills.choices?.map((choice, index) => (
        <ChoiceSelector
          key={index}
          choice={choice}
          choiceIndex={index}
          selectedSkills={choiceSelections[index] || []}
          allSelectedSkills={allSelectedSkills}
          era={era}
          onSelect={(skillId) => handleChoiceSelect(index, skillId)}
          onDeselect={(skillId) => handleChoiceDeselect(index, skillId)}
        />
      ))}

      {/* 個人專長 */}
      {normalizedOccupationSkills.personal &&
        normalizedOccupationSkills.personal > 0 && (
        <PersonalSkillsSelector
          count={normalizedOccupationSkills.personal}
          selectedSkills={personalSelections}
          allSelectedSkills={allSelectedSkills}
          era={era}
          onSelect={handlePersonalSelect}
          onDeselect={handlePersonalDeselect}
        />
      )}
    </div>
  );
}
