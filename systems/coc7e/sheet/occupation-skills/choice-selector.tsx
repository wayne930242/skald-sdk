"use client";

import { useState, useMemo, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@skald/sheet-sdk/components/ui/dialog";
import { SkillPicker } from "@skald/sheet-sdk/modules/character/ui/fields/skill-picker";
import type { SkillItemData } from "@skald/types/schema";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import { getAllowedSkillIds, type SkillChoice } from "../occupation-skill-selection";
import { getChoiceLabel } from "./choice-label";
import { SkillBadge } from "./skill-badge";

interface ChoiceSelectorProps {
  choice: SkillChoice;
  choiceIndex: number;
  selectedSkills: string[];
  allSelectedSkills: string[];
  era: string;
  onSelect: (skillId: string) => void;
  onDeselect: (skillId: string) => void;
}

export function ChoiceSelector({
  choice,
  selectedSkills,
  allSelectedSkills,
  era,
  onSelect,
  onDeselect,
}: ChoiceSelectorProps) {
  const t = useTranslations("skill");
  const tModal = useTranslations("occupationSkillsModal");
  const [dialogOpen, setDialogOpen] = useState(false);
  const family = useCoc7eFamilyData();
  const skillsMaster = family.skillsMaster;

  const allowedSkillIds = useMemo(
    () => getAllowedSkillIds(choice, family),
    [choice, family],
  );

  // 過濾掉已選擇的技能
  const availableSkills = useMemo(() => {
    return skillsMaster.skills.filter(
      (skill) =>
        allowedSkillIds.includes(skill.id) &&
        !allSelectedSkills.includes(skill.id),
    );
  }, [skillsMaster, allowedSkillIds, allSelectedSkills]);

  // 過濾專門技能群組
  const filteredSpecializations = useMemo(() => {
    return skillsMaster.specializations.filter((group) =>
      allowedSkillIds.some(
        (id) =>
          id === group.id ||
          id.startsWith(group.id) ||
          group.options.some((opt) => id === opt.id),
      ),
    );
  }, [skillsMaster, allowedSkillIds]);

  const remaining = choice.count - selectedSkills.length;
  const label = getChoiceLabel(choice, t, tModal, family.slug);

  const handleSelectSkill = useCallback(
    (skill: SkillItemData) => {
      if (remaining > 0) {
        onSelect(skill.id);
        if (remaining === 1) {
          setDialogOpen(false);
        }
      }
    },
    [remaining, onSelect],
  );

  return (
    <div className="border rounded-lg p-3 bg-card space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{label}</span>
          <span className="text-xs text-muted-foreground">
            {tModal("choiceProgress", { count: choice.count, remaining })}
          </span>
        </div>
        {remaining > 0 && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="w-4 h-4 mr-1" />
                {tModal("select")}
              </Button>
            </DialogTrigger>
            <DialogContent size="reading" className="flex flex-col overflow-hidden">
              <DialogHeader>
                <DialogTitle>{tModal("selectTitle", { label })}</DialogTitle>
              </DialogHeader>
              <SkillPicker
                availableSkills={availableSkills}
                specializations={filteredSpecializations}
                era={era}
                allowedSkillIds={allowedSkillIds}
                onSelectSkill={handleSelectSkill}
                showCustomTab={false}
                className="flex-1 overflow-hidden"
              />
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* 已選擇的技能 */}
      {selectedSkills.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedSkills.map((skillId) => (
            <SkillBadge
              key={skillId}
              skillId={skillId}
              onRemove={() => onDeselect(skillId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
