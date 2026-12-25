"use client";

import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import { normalizeCoc7eSkillId } from "@skald/system-coc7e/public/skill-id-normalization";

interface SkillBadgeProps {
  skillId: string;
  isFixed?: boolean;
  onRemove?: () => void;
}

export function SkillBadge({ skillId, isFixed, onRemove }: SkillBadgeProps) {
  const t = useTranslations("skill");
  const systemId = useCoc7eFamilyData().slug;
  const normalizedSkillId = normalizeCoc7eSkillId(skillId, systemId);

  let name: string;
  try {
    name = normalizedSkillId ? t(normalizedSkillId) : skillId;
  } catch {
    name = skillId.startsWith("unknown:") ? skillId.slice(8) : skillId;
  }

  const baseClass =
    "inline-flex items-center gap-1 px-2 py-1 text-xs rounded border";

  if (isFixed) {
    return (
      <span
        className={`${baseClass} bg-badge-fixed-bg text-badge-fixed-foreground border-badge-fixed/30`}
      >
        <Check className="w-3 h-3" />
        {name}
      </span>
    );
  }

  return (
    <span
      className={`${baseClass} bg-badge-selected-bg text-badge-selected-foreground border-badge-selected/30`}
    >
      <Check className="w-3 h-3" />
      {name}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-1 hover:text-destructive"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </span>
  );
}
