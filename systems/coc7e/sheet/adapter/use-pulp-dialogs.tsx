"use client";

import { useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { OccupationSkillsSelector } from "../occupation-skills/occupation-skills-selector";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@skald/sheet-sdk/components/ui/dialog";
import type { OccupationSkillsDef, TalentsModalContext, ArchetypeSkillsModalContext } from "../types";
import type { TalentsData } from "@skald/system-coc7e/public/types";

export function usePulpDialogs(talentsData: TalentsData) {
  const tTalent = useTranslations("talent");
  const tTalentCategory = useTranslations("talentCategory");
  const tTalentsModal = useTranslations("talentsModal");
  const tArchetypeModal = useTranslations("archetypeSkillsModal");

  const [isTalentsModalOpen, setIsTalentsModalOpen] = useState(false);
  const [isArchetypeSkillsModalOpen, setIsArchetypeSkillsModalOpen] =
    useState(false);
  const [talentsModalContext, setTalentsModalContext] =
    useState<TalentsModalContext | null>(null);
  const [archetypeSkillsModalContext, setArchetypeSkillsModalContext] =
    useState<ArchetypeSkillsModalContext | null>(null);

  const handleOpenTalentsModal = useCallback(
    (
      data: Record<string, unknown>,
      setData: (
        updater:
          | Record<string, unknown>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      ) => void,
    ) => {
      const selectedTalents =
        (data.selectedTalents as string[] | undefined) || [];
      const pulpSettings = data.pulpSettings as
        | { talentLimit?: number }
        | undefined;
      const talentLimit = pulpSettings?.talentLimit || 2;

      setTalentsModalContext({ selectedTalents, talentLimit, setData });
      setIsTalentsModalOpen(true);
    },
    [],
  );

  const handleOpenArchetypeSkillsModal = useCallback(
    (
      data: Record<string, unknown>,
      setData: (
        updater:
          | Record<string, unknown>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      ) => void,
    ) => {
      const archetypeInfo = data.archetypeInfo as
        | { name?: string; skills?: OccupationSkillsDef }
        | undefined;

      if (!archetypeInfo?.name || !archetypeInfo?.skills) return;

      // selectedArchetypeSkills 存放用戶從 choices 中選擇的技能
      const selectedSkills =
        (data.selectedArchetypeSkills as string[] | undefined) || [];

      setArchetypeSkillsModalContext({
        archetypeName: archetypeInfo.name,
        skillsDef: archetypeInfo.skills,
        selectedSkills,
        setData,
      });
      setIsArchetypeSkillsModalOpen(true);
    },
    [],
  );

  const handleTalentToggle = useCallback(
    (talentId: string) => {
      if (!talentsModalContext) return;

      const { selectedTalents, talentLimit, setData } = talentsModalContext;
      const isSelected = selectedTalents.includes(talentId);

      let newSelected: string[];
      if (isSelected) {
        newSelected = selectedTalents.filter((id) => id !== talentId);
      } else {
        if (selectedTalents.length >= talentLimit) return;
        newSelected = [...selectedTalents, talentId];
      }

      setData((prev) => ({ ...prev, selectedTalents: newSelected }));
      setTalentsModalContext((ctx) =>
        ctx ? { ...ctx, selectedTalents: newSelected } : null,
      );
    },
    [talentsModalContext],
  );

  const handleArchetypeSkillsChange = useCallback(
    (skills: string[]) => {
      if (!archetypeSkillsModalContext) return;

      const { skillsDef, setData } = archetypeSkillsModalContext;
      // 固定技能 + 用戶選擇的技能 = 所有可使用原型點數的技能
      const fixedSkills = skillsDef.fixed || [];
      const allArchetypeSkills = [...fixedSkills, ...skills];

      // 更新 archetypeSkills（所有可用點數的技能）和 selectedArchetypeSkills（用戶選擇的）
      setData((prev) => ({
        ...prev,
        archetypeSkills: allArchetypeSkills,
        selectedArchetypeSkills: skills,
      }));
      setArchetypeSkillsModalContext((ctx) =>
        ctx ? { ...ctx, selectedSkills: skills } : null,
      );
    },
    [archetypeSkillsModalContext],
  );

  const handleCloseTalentsModal = useCallback(() => {
    setIsTalentsModalOpen(false);
    setTalentsModalContext(null);
  }, []);

  const handleCloseArchetypeSkillsModal = useCallback(() => {
    setIsArchetypeSkillsModalOpen(false);
    setArchetypeSkillsModalContext(null);
  }, []);

  const talentsDialog = (
    <Dialog
      open={isTalentsModalOpen}
      onOpenChange={(open) => !open && handleCloseTalentsModal()}
    >
      <DialogContent size="reading">
        <DialogHeader>
          <DialogTitle>{tTalentsModal("title")}</DialogTitle>
          <DialogDescription>
            {tTalentsModal("description", {
              selected: talentsModalContext?.selectedTalents.length || 0,
              limit: talentsModalContext?.talentLimit || 2,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="grid items-start gap-6 sm:grid-cols-2">
          {talentsData?.categories.map((categoryId) => (
            <div key={categoryId} className="space-y-3">
              <h3 className="font-semibold text-sm border-b pb-1">
                {tTalentCategory(categoryId)}
              </h3>
              <div className="space-y-2">
                {talentsData?.talents
                  .filter((talent) => talent.category === categoryId)
                  .map((talent) => {
                    const isSelected =
                      talentsModalContext?.selectedTalents.includes(
                        talent.id,
                      ) || false;
                    const isDisabled =
                      !isSelected &&
                      (talentsModalContext?.selectedTalents.length || 0) >=
                        (talentsModalContext?.talentLimit || 2);

                    return (
                      <div
                        key={talent.id}
                        className={`flex items-start gap-3 p-2 rounded-md border cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-primary/10 border-primary"
                            : isDisabled
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-muted"
                        }`}
                        onClick={() =>
                          !isDisabled && handleTalentToggle(talent.id)
                        }
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isDisabled}
                          onChange={() => {}}
                          className="mt-1"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm">
                            {tTalent(`${talent.id}.name`)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {tTalent(`${talent.id}.description`)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );

  const archetypeSkillsDialog = (
    <Dialog
      open={isArchetypeSkillsModalOpen}
      onOpenChange={(open) => !open && handleCloseArchetypeSkillsModal()}
    >
      <DialogContent size="xl" className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tArchetypeModal("title")}</DialogTitle>
          <DialogDescription>
            {archetypeSkillsModalContext?.archetypeName &&
              tArchetypeModal("description", {
                name: archetypeSkillsModalContext.archetypeName,
              })}
            <br />
            <span className="text-xs">{tArchetypeModal("hint")}</span>
          </DialogDescription>
        </DialogHeader>

        {archetypeSkillsModalContext?.skillsDef && (
          <OccupationSkillsSelector
            occupationSkills={archetypeSkillsModalContext.skillsDef}
            selectedSkills={archetypeSkillsModalContext.selectedSkills}
            onSelectionChange={handleArchetypeSkillsChange}
            editable
          />
        )}
      </DialogContent>
    </Dialog>
  );

  return { handleOpenTalentsModal, handleOpenArchetypeSkillsModal, talentsDialog, archetypeSkillsDialog };
}
