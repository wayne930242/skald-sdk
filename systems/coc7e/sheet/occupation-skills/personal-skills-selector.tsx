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
import { SkillBadge } from "./skill-badge";

interface PersonalSkillsSelectorProps {
  count: number;
  selectedSkills: string[];
  allSelectedSkills: string[];
  era: string;
  onSelect: (skillId: string) => void;
  onDeselect: (skillId: string) => void;
}

export function PersonalSkillsSelector({
  count,
  selectedSkills,
  allSelectedSkills,
  era,
  onSelect,
  onDeselect,
}: PersonalSkillsSelectorProps) {
  const tModal = useTranslations("occupationSkillsModal");
  const [dialogOpen, setDialogOpen] = useState(false);
  const skillsMaster = useCoc7eFamilyData().skillsMaster;

  // 過濾掉已選擇的技能
  const availableSkills = useMemo(() => {
    return skillsMaster.skills.filter(
      (skill) => !allSelectedSkills.includes(skill.id),
    );
  }, [skillsMaster, allSelectedSkills]);

  const remaining = count - selectedSkills.length;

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
          <span className="text-sm font-medium">
            {tModal("personalSpecialty")}
          </span>
          <span className="text-xs text-muted-foreground">
            {tModal("choiceProgress", { count, remaining })}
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
                <DialogTitle>{tModal("selectPersonalSpecialty")}</DialogTitle>
              </DialogHeader>
              <SkillPicker
                availableSkills={availableSkills}
                specializations={skillsMaster.specializations}
                era={era}
                onSelectSkill={handleSelectSkill}
                showCustomTab={true}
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
