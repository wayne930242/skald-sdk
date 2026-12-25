"use client";

import { useMemo } from "react";
import type { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import { normalizeCoc7eSkillId } from "@skald/system-coc7e/public/skill-id-normalization";
import {
  getAllowedSkillIds,
  claimFixedSkills,
  isSkillMatchAllowed,
  type createSpecializationNameMatcher,
} from "../occupation-skill-selection";
import type { OccupationSkillsDef } from "./occupation-skills-types";
import { getChoiceLabel, type ModalTranslator } from "./choice-label";

function isExplicitSpecializationId(skillId: string): boolean {
  return skillId.includes(":");
}

interface SelectionWarning {
  type: "choice_shortage" | "personal_shortage" | "missing_required";
  choiceIndex?: number;
  required?: number;
  selected?: number;
  missingSkills?: string[];
}

interface OccupationSkillWarningsOptions {
  isCharacterSkillsMode: boolean;
  resolvedSelectedSkills: string[];
  allSelectedSkills: string[];
  fixedNameMatches: ReturnType<typeof createSpecializationNameMatcher>;
  fixedSkills: string[];
  normalizedOccupationSkills: OccupationSkillsDef;
  family: ReturnType<typeof useCoc7eFamilyData>;
  t: ModalTranslator;
  tModal: ModalTranslator;
  systemId: string;
}

export function useOccupationSkillWarnings({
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
}: OccupationSkillWarningsOptions) {
  const selectionWarnings = useMemo<SelectionWarning[]>(() => {
    const warnings: SelectionWarning[] = [];
    const evaluationSelectedSkills = isCharacterSkillsMode
      ? resolvedSelectedSkills
      : allSelectedSkills;

    const { missing: missingRequired, claimedRows } = claimFixedSkills(
      fixedSkills,
      evaluationSelectedSkills,
      fixedNameMatches,
    );
    if (missingRequired.length > 0) {
      warnings.push({
        type: "missing_required",
        missingSkills: missingRequired,
      });
    }
    const selectedNonFixed = evaluationSelectedSkills.filter(
      (skillId) => !claimedRows.has(skillId),
    );

    const usedSkillIds = new Set<string>();
    normalizedOccupationSkills.choices?.forEach((choice, choiceIndex) => {
      const allowedIds = getAllowedSkillIds(choice, family);
      let matched = 0;
      for (const selectedId of selectedNonFixed) {
        if (usedSkillIds.has(selectedId)) continue;
        const isMatched = allowedIds.some((allowedId) =>
          isSkillMatchAllowed(selectedId, allowedId),
        );
        if (isMatched) {
          usedSkillIds.add(selectedId);
          matched += 1;
          if (matched >= choice.count) break;
        }
      }

      if (matched < choice.count) {
        warnings.push({
          type: "choice_shortage",
          choiceIndex,
          required: choice.count,
          selected: matched,
        });
      }
    });

    // Explicitly listed specializations in occupation definition should never
    // be counted as personal specialties, even when they are not consumed by
    // the choice quota.
    const explicitListedSpecializations = new Set(
      (normalizedOccupationSkills.choices || [])
        .filter((choice) => choice.type === "list")
        .flatMap((choice) => choice.options || [])
        .filter(isExplicitSpecializationId),
    );

    const personalRequired = normalizedOccupationSkills.personal || 0;
    if (personalRequired > 0) {
      const personalSelectedCount = selectedNonFixed.filter(
        (skillId) =>
          skillId !== "credit_rating" &&
          !usedSkillIds.has(skillId) &&
          !Array.from(explicitListedSpecializations).some((explicitId) =>
            isSkillMatchAllowed(skillId, explicitId),
          ),
      ).length;
      if (personalSelectedCount < personalRequired) {
        warnings.push({
          type: "personal_shortage",
          required: personalRequired,
          selected: personalSelectedCount,
        });
      }
    }

    return warnings;
  }, [
    isCharacterSkillsMode,
    resolvedSelectedSkills,
    allSelectedSkills,
    fixedNameMatches,
    fixedSkills,
    normalizedOccupationSkills.choices,
    normalizedOccupationSkills.personal,
    family,
  ]);

  return selectionWarnings.length > 0 && (
    <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning space-y-1">
      {selectionWarnings.map((warning, idx) => {
        if (warning.type === "choice_shortage") {
          const choiceDef =
            normalizedOccupationSkills.choices?.[warning.choiceIndex || 0];
          const choiceLabel = choiceDef
            ? getChoiceLabel(choiceDef, t, tModal, systemId)
            : tModal("unknownChoice");
          return (
            <div key={`warn-${idx}`}>
              {tModal("warningChoiceShortage", {
                choice: choiceLabel,
                selected: warning.selected ?? 0,
                required: warning.required ?? 0,
              })}
            </div>
          );
        }
        if (warning.type === "missing_required") {
          const missing = (warning.missingSkills || [])
            .map((skillId) => {
              const normalizedId =
                normalizeCoc7eSkillId(skillId, systemId) || skillId;
              try {
                return t(normalizedId);
              } catch {
                return skillId;
              }
            })
            .join(tModal("listSeparator"));
          return (
            <div key={`warn-${idx}`}>
              {tModal("warningMissingRequiredDetails", {
                skills: missing,
              })}
            </div>
          );
        }
        return (
          <div key={`warn-${idx}`}>
            {tModal("warningPersonalShortage", {
              selected: warning.selected ?? 0,
              required: warning.required ?? 0,
            })}
          </div>
        );
      })}
    </div>
  );
}
