"use client";

import * as React from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { AddSkillDialog } from "@skald/sheet-sdk/modules/character/ui/fields/add-skill-dialog";
import type { SkillItemData as TypedSkillItemData } from "@skald/types/schema";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import type { RollConfig } from "@skald/dice/roll-expression";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import type { RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import { buildRollExpression } from "@skald/sheet-sdk/modules/rolls";
import {
  parseSkillId,
  skillDisplayName,
  skillTargetValue,
  type SkillCategory,
  type SkillItemRowProps,
  type SkillListInputProps,
} from "./skill-list-model";
import type { SkillItemData } from "@skald/system-coc7e/public/types";

export function SkillListEditor({
  SkillItemRow,
  skills,
  onSkillsChange,
  categories,
  showBase = true,
  showHalf = true,
  showFifth = true,
  showImproved = true,
  allowAdd = true,
  allowRemove = true,
  maxItems,
  defaultBaseValue = 1,
  editable = true,
  layout,
  className,
  occupationalSkills = [],
  archetypeSkills = [],
  skillPoints: _skillPoints,
  onSkillPointsChange: _onSkillPointsChange,
  maxSkillValue = 99,
  era,
  availableSkills,
  specializations,
  viewMode = "print",
  onSkillRoll,
}: SkillListInputProps & { SkillItemRow: React.ComponentType<SkillItemRowProps> }) {
  const { t } = useSchemaI18n();
  const rollContext = useRollOptional();

  // 取得技能顯示名稱（用於擲骰）
  const getSkillDisplayName = React.useCallback(
    (skill: SkillItemData): string => skillDisplayName(t, skill),
    [t],
  );

  // 建立技能擲骰處理器
  // 優先使用 onSkillRoll 回調，若無則使用 rollContext
  const createSkillRollHandler = React.useCallback(
    (skill: SkillItemData) => {
      // 計算技能實際值
      const effectiveValue = skillTargetValue(skill);
      const displayName = getSkillDisplayName(skill);

      // 優先使用外部傳入的 onSkillRoll
      if (onSkillRoll) {
        return (payload: RollControlPayload) => {
          onSkillRoll(displayName, effectiveValue, skill, payload);
        };
      }

      // 若無 onSkillRoll，使用 rollContext
      if (rollContext) {
        return async (payload: RollControlPayload) => {
          const expression = buildRollExpression("coc7:1d100<={{@target}}", {
            cocBonusDice: payload.bonusDice,
            flatModifier: payload.flatModifier,
            extraDice: payload.extraDice,
          });
          const rollConfig: RollConfig = {
            expression,
            target: "session",
          };
          // 舊呼叫端的 payload 沒有難度：當作一般
          const declared = payload.difficulty && payload.difficulty !== "regular" ? payload.difficulty : undefined;
          if (!declared && !payload.visibility) {
            await rollContext.executeRoll(rollConfig, { target: effectiveValue }, displayName);
          } else {
            await rollContext.executeRoll(
              rollConfig,
              { target: effectiveValue },
              displayName,
              undefined,
              { ...(declared && { difficulty: declared }), ...(payload.visibility && { visibility: payload.visibility }) },
            );
          }
        };
      }

      return undefined;
    },
    [onSkillRoll, getSkillDisplayName, rollContext],
  );

  // 過濾掉因時代隱藏的技能
  const displayedSkills = React.useMemo(() => {
    return skills.filter((skill) => {
      // 如果有 hiddenByEra 屬性且為 true，則隱藏
      const typedSkill = skill as SkillItemData & { hiddenByEra?: boolean };
      return !typedSkill.hiddenByEra;
    });
  }, [skills]);

  // 檢查技能是否為職業技能
  // credit_rating（信用評級）永遠視為職業技能
  const isOccupationalSkill = (skill: Pick<SkillItemData, "id" | "occupational">): boolean => {
    if (skill.occupational === true) return true;
    if (skill.id === "credit_rating") return true;
    return occupationalSkills.includes(skill.id);
  };

  // 檢查技能是否為原型技能（可使用獎勵點）
  // 列帶 archetypal 旗標（精靈寫入）即是；否則 archetypeSkills 使用技能 ID，直接比對即可
  const isArchetypeSkill = React.useCallback(
    (skill: Pick<SkillItemData, "id" | "archetypal">): boolean => {
      if (skill.archetypal === true) return true;
      if (archetypeSkills.length === 0) return false;
      return archetypeSkills.includes(skill.id);
    },
    [archetypeSkills],
  );

  const handleSkillChange = (
    skillId: string,
    field: keyof SkillItemData,
    value: unknown,
  ) => {
    if (!onSkillsChange) return;

    const newSkills = skills.map((s) =>
      s.id === skillId ? { ...s, [field]: value } : s,
    );
    onSkillsChange(newSkills);
  };

  // 透過 Dialog 新增技能（支援 era-based filtering）
  const handleAddSkillFromDialog = (newSkill: TypedSkillItemData) => {
    if (!onSkillsChange) return;
    if (maxItems && skills.length >= maxItems) return;

    // 轉換為本地 SkillItemData 格式
    const skill: SkillItemData = {
      id: newSkill.id,
      name: newSkill.name,
      baseValue: newSkill.baseValue,
      value: newSkill.value,
      category: newSkill.category,
      improved: newSkill.improved ?? false,
      isSpecialization: newSkill.isSpecialization,
      specializationName: newSkill.specializationName,
      canImprove: newSkill.canImprove,
      isUserAdded: newSkill.isUserAdded, // 保留用戶新增標記
    };

    onSkillsChange([...skills, skill]);
  };

  // 更新現有技能（用於填充空白專門技能格子）
  const handleUpdateSkill = (
    skillId: string,
    updates: Partial<SkillItemData>,
  ) => {
    if (!onSkillsChange) return;
    const newSkills = skills.map((s) =>
      s.id === skillId ? { ...s, ...updates } : s,
    );
    onSkillsChange(newSkills);
  };

  const handleRemoveSkill = (skillId: string) => {
    if (!onSkillsChange) return;
    const newSkills = skills.filter((s) => s.id !== skillId);
    onSkillsChange(newSkills);
  };

  const canAdd =
    allowAdd && editable && (!maxItems || skills.length < maxItems);

  // 如果有分類定義，按分類分組顯示
  if (categories && categories.length > 0) {
    // 按分類分組（使用過濾後的 displayedSkills）
    const groupedSkills: Record<string, SkillItemData[]> = {};
    const hasOtherCategory = categories.some((cat) => cat.id === "other");
    const fallbackCategoryId = hasOtherCategory ? "other" : "custom";

    categories.forEach((cat) => {
      groupedSkills[cat.id] = [];
    });

    if (!hasOtherCategory) {
      groupedSkills["custom"] = []; // 只有無 other 時才建立 custom
    }

    displayedSkills.forEach((skill) => {
      const cat = skill.category || fallbackCategoryId;
      if (groupedSkills[cat]) {
        groupedSkills[cat].push(skill);
      } else {
        groupedSkills[fallbackCategoryId].push(skill);
      }
    });

    // 對每個分類內的技能排序，使同類專門技能排在一起
    // 排序規則：
    // 1. 非專門技能排在前面
    // 2. 專門技能按 parentSkillId 分組
    // 3. 同一 parentSkillId 的技能按 ID 排序
    Object.keys(groupedSkills).forEach((catId) => {
      groupedSkills[catId].sort((a, b) => {
        const parsedA = parseSkillId(a.id);
        const parsedB = parseSkillId(b.id);

        // 非專門技能排在前面
        const isSpecA =
          a.isSpecialization || parsedA.parentSkillId !== undefined;
        const isSpecB =
          b.isSpecialization || parsedB.parentSkillId !== undefined;

        if (!isSpecA && isSpecB) return -1;
        if (isSpecA && !isSpecB) return 1;

        // 都是專門技能時，按 parentSkillId 分組
        if (isSpecA && isSpecB) {
          const parentA = parsedA.parentSkillId || a.id;
          const parentB = parsedB.parentSkillId || b.id;

          if (parentA !== parentB) {
            return parentA.localeCompare(parentB);
          }

          // 同一父技能下，按 ID 排序
          return a.id.localeCompare(b.id);
        }

        // 都是非專門技能，按 ID 排序
        return a.id.localeCompare(b.id);
      });
    });

    // 建立扁平化的渲染列表（標題和技能交錯）
    const renderItems: Array<
      | { type: "header"; category: SkillCategory }
      | { type: "skill"; skill: SkillItemData }
      | { type: "add"; category: string }
    > = [];

    categories.forEach((category) => {
      const categorySkills = groupedSkills[category.id];
      const shouldShowAddRow = canAdd && category.id === fallbackCategoryId;
      if (categorySkills.length > 0 || shouldShowAddRow) {
        renderItems.push({ type: "header", category });
        categorySkills.forEach((skill) => {
          renderItems.push({ type: "skill", skill });
        });
        if (shouldShowAddRow) {
          renderItems.push({ type: "add", category: category.id });
        }
      }
    });

    // 自訂技能（僅在 schema 沒有 other 分類時顯示）
    if (!hasOtherCategory && (groupedSkills["custom"].length > 0 || canAdd)) {
      renderItems.push({
        type: "header",
        category: { id: "custom", label: t("customSkills") },
      });
      groupedSkills["custom"].forEach((skill) => {
        renderItems.push({ type: "skill", skill });
      });
      if (canAdd) {
        renderItems.push({ type: "add", category: "custom" });
      }
    }

    // 固定每欄 22 個項目（包含標題）
    const maxRows = 22;

    // web 模式使用 CSS columns（自動垂直排列），print 模式使用固定 grid
    const containerClassName =
      viewMode === "web" ? "columns-1 md:columns-2 2xl:columns-3 gap-0" : "";
    const containerInlineStyle: React.CSSProperties =
      viewMode === "print"
        ? {
            display: "grid",
            gridTemplateRows: `repeat(${maxRows}, auto)`,
            gridTemplateColumns: "repeat(3, 1fr)",
            gridAutoFlow: "column",
            gap: 0,
          }
        : {};

    // web 模式使用更大的字體
    const webHeaderTextClass = viewMode === "web" ? "text-xs" : "text-3xs";

    return (
      <div className={cn("border border-foreground print:border-black", className)}>
        <div className={containerClassName} style={containerInlineStyle}>
          {renderItems.map((item) => {
            if (item.type === "header") {
              return (
                <div
                  key={`header-${item.category.id}`}
                  className={cn(
                    "bg-muted border-b border-r border-border px-1 py-[1px] font-bold text-muted-foreground tracking-wider min-w-0 overflow-hidden",
                    webHeaderTextClass,
                    viewMode === "web" && "break-inside-avoid",
                  )}
                >
                  {item.category.label}
                </div>
              );
            }
            if (item.type === "skill") {
              return (
                <SkillItemRow
                  key={item.skill.id}
                  skill={item.skill}
                  showBase={showBase}
                  showHalf={showHalf}
                  showFifth={showFifth}
                  showImproved={showImproved && item.skill.canImprove !== false}
                  allowRemove={
                    allowRemove && editable && item.skill.isUserAdded === true
                  }
                  editable={editable}
                  isOccupational={isOccupationalSkill(item.skill)}
                  isArchetype={isArchetypeSkill(item.skill)}
                  maxValue={maxSkillValue}
                  onChange={(field, value) =>
                    handleSkillChange(item.skill.id, field, value)
                  }
                  onRemove={() => handleRemoveSkill(item.skill.id)}
                  onRoll={createSkillRollHandler(item.skill)}
                  viewMode={viewMode}
                />
              );
            }
            if (item.type === "add") {
              return (
                <AddSkillDialog
                  key={`add-${item.category}`}
                  availableSkills={availableSkills || []}
                  specializations={specializations || []}
                  era={era || "1920s"}
                  onAddSkill={handleAddSkillFromDialog}
                  onUpdateSkill={handleUpdateSkill}
                  currentSkills={skills}
                  defaultBaseValue={defaultBaseValue}
                />
              );
            }
            return null;
          })}
        </div>
      </div>
    );
  }

  // 無分類時的原有行為
  // web 模式使用 CSS columns（自動垂直排列），print 模式使用固定 grid
  const nonCatContainerClassName =
    viewMode === "web" ? "columns-1 md:columns-2 2xl:columns-3 gap-0" : "";
  const nonCatContainerStyle: React.CSSProperties =
    viewMode === "print"
      ? layout?.flow === "column" && layout.maxRows
        ? {
            display: "grid",
            gridTemplateRows: `repeat(${layout.maxRows}, auto)`,
            gridAutoFlow: "column",
            gridAutoColumns: "1fr",
            gap: 0,
          }
        : {
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 0,
          }
      : {};

  return (
    <div className={cn("border border-foreground print:border-black", className)}>
      <div className={nonCatContainerClassName} style={nonCatContainerStyle}>
        {displayedSkills.map((skill) => (
          <SkillItemRow
            key={skill.id}
            skill={skill}
            showBase={showBase}
            showHalf={showHalf}
            showFifth={showFifth}
            showImproved={showImproved}
            allowRemove={allowRemove && editable && skill.isUserAdded === true}
            editable={editable}
            isOccupational={isOccupationalSkill(skill)}
            isArchetype={isArchetypeSkill(skill)}
            maxValue={maxSkillValue}
            viewMode={viewMode}
            onChange={(field, value) =>
              handleSkillChange(skill.id, field, value)
            }
            onRemove={() => handleRemoveSkill(skill.id)}
            onRoll={createSkillRollHandler(skill)}
          />
        ))}
        {canAdd && (
          <AddSkillDialog
            availableSkills={availableSkills || []}
            specializations={specializations || []}
            era={era || "1920s"}
            onAddSkill={handleAddSkillFromDialog}
            onUpdateSkill={handleUpdateSkill}
            currentSkills={skills}
            defaultBaseValue={defaultBaseValue}
          />
        )}
      </div>
    </div>
  );
}
