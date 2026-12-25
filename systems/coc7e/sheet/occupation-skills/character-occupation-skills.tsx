"use client";

import { Trash2 } from "lucide-react";
import { AddSkillDialog } from "@skald/sheet-sdk/modules/character/ui/fields/add-skill-dialog";
import type { SkillItemData } from "@skald/types/schema";
import type { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import { parseParentSkillId } from "../occupation-skill-selection";
import type { ReactNode } from "react";
import type { ModalTranslator } from "./choice-label";
import type { useCharacterOccupationSkills } from "./use-character-occupation-skills";

function getSkillDisplayName(
  skill: SkillItemData,
  t: (key: string) => string,
): string {
  const parentId = parseParentSkillId(skill.id);
  const parentName = (() => {
    try {
      return t(parentId);
    } catch {
      return parentId;
    }
  })();

  if (skill.isSpecialization || parentId !== skill.id) {
    if (skill.specializationName?.trim()) {
      return `${parentName}: ${skill.specializationName.trim()}`;
    }
    if (parentId === skill.id) return parentName;
    return `${parentName}: ${skill.id}`;
  }

  try {
    return t(skill.id);
  } catch {
    return skill.id;
  }
}

interface CharacterOccupationSkillsProps extends ReturnType<typeof useCharacterOccupationSkills> {
  currentSkills: SkillItemData[];
  skillsMaster: ReturnType<typeof useCoc7eFamilyData>["skillsMaster"];
  era: string;
  warningBlock: ReactNode;
  t: ModalTranslator;
  tModal: ModalTranslator;
}

export function CharacterOccupationSkills({
  currentSkills,
  skillsMaster,
  era,
  warningBlock,
  t,
  tModal,
  fixedSet,
  selectedSet,
  lockedSet,
  characterAvailableSkills,
  handleToggleCharacterSkill,
  handleAddCharacterSkill,
  handleRemoveCharacterSkill,
  handleUpdateCharacterSpecializationName,
}: CharacterOccupationSkillsProps) {
  return (
    <div className="space-y-4">
      <div className="border rounded-lg p-3 bg-card space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">{tModal("characterSkills")}</span>
          <AddSkillDialog
            availableSkills={characterAvailableSkills}
            specializations={skillsMaster.specializations}
            era={era}
            onAddSkill={handleAddCharacterSkill}
          />
        </div>

        {warningBlock}

        <div className="max-h-[360px] overflow-y-auto border rounded-md divide-y">
          {currentSkills.map((skill) => {
            const checked = fixedSet.has(skill.id) || selectedSet.has(skill.id);
            const isLocked = lockedSet.has(skill.id);
            const isSpecialization = skill.isSpecialization || parseParentSkillId(skill.id) !== skill.id;
            const canRemove =
              skill.isUserAdded === true && !fixedSet.has(skill.id) && !isLocked;
            const checkboxId = `occupation-skill-${skill.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
            return (
              <div
                key={skill.id}
                className="flex items-center gap-2 px-3 py-2 text-sm"
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={checked}
                  disabled={fixedSet.has(skill.id) || isLocked}
                  onChange={(e) =>
                    handleToggleCharacterSkill(skill.id, e.target.checked)
                  }
                />
                {isSpecialization ? (
                  <div className="flex-1 min-w-0 flex items-center gap-1">
                    <label
                      htmlFor={checkboxId}
                      className="text-muted-foreground whitespace-nowrap cursor-pointer"
                    >
                      {(() => {
                        const parentId = parseParentSkillId(skill.id);
                        try {
                          return t(parentId);
                        } catch {
                          return parentId;
                        }
                      })()}
                      :
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={skill.specializationName || ""}
                      placeholder={tModal("specializationPlaceholder")}
                      onChange={(e) =>
                        handleUpdateCharacterSpecializationName(
                          skill.id,
                          e.target.value,
                        )
                      }
                      className="min-w-0 flex-1 bg-transparent border-b border-dashed border-border outline-none"
                    />
                  </div>
                ) : (
                  <label
                    htmlFor={checkboxId}
                    className="flex-1 min-w-0 truncate cursor-pointer"
                  >
                    {getSkillDisplayName(skill, t)}
                  </label>
                )}
                {canRemove && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCharacterSkill(skill.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
