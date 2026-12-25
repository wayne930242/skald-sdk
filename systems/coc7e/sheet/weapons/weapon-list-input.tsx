"use client";

import * as React from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { Plus, X, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@skald/sheet-sdk/components/ui/dialog";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { ResponsiveDataTable } from "@skald/sheet-sdk/modules/character/ui/fields/responsive-data-table";
import type { SkillItemData } from "@skald/system-coc7e/public/types";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useDifficultySupported } from "@skald/sheet-sdk/modules/rolls/ui/hooks/use-difficulty-supported";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import { WeaponCards } from "./weapon-cards";
import { WeaponTable } from "./weapon-table";
import { isWeaponDamageSyntaxValid, normalizeWeaponDamageInput } from "./weapon-damage";
import { useWeaponRolls } from "./use-weapon-rolls";
import { useWeaponRowEditors } from "./use-weapon-row-editors";
import type { WeaponOption } from "@skald/system-coc7e/public/types";

// ============================================================================
// Types
// ============================================================================

export interface WeaponItemData {
  id: string;
  /** The family catalog's weapon a row came from; absent on a custom weapon. */
  catalogId?: string;
  name: string;
  skill: string;
  skillValue?: number;
  damage: string;
  range: string;
  attacks: string;
  ammo: string;
  malfunction?: string;
}

/** 技能 ID 到基礎值的對應表 */
export type SkillBaseValueMap = Record<string, number>;

export interface WeaponListInputProps {
  /** 武器列表 */
  weapons: WeaponItemData[];
  /** 武器變更回調 */
  onWeaponsChange?: (weapons: WeaponItemData[]) => void;
  /** 可選武器資料 */
  weaponOptions?: WeaponOption[];
  /** 角色技能資料（用於查詢技能值） */
  skills?: SkillItemData[];
  /** 技能基礎值對照表（用於角色卡上未列出的技能） */
  skillBaseValues?: SkillBaseValueMap;
  /** 最大武器數量 */
  maxItems?: number;
  /** 是否可編輯 */
  editable?: boolean;
  /** 自訂 className */
  className?: string;
  /** 顯示模式 */
  viewMode?: "print" | "web";
  /** 翻譯函數：武器 ID -> 顯示名稱 */
  translateWeapon?: (weaponId: string) => string;
  /** 翻譯函數：技能 ID -> 顯示名稱 */
  translateSkill?: (skillId: string) => string;
  /** 角色傷害加值（DB），可為數字或骰子字串（如 +1D4） */
  damageBonus?: string | number;
  /** 呈現方式：`cards` 以武器卡顯示（命中與傷害兩顆擲骰鈕）；省略為表格 */
  display?: "cards";
}

// ============================================================================
// WeaponListInput Component
// ============================================================================

export function WeaponListInput({
  weapons,
  onWeaponsChange,
  weaponOptions = [],
  skills = [],
  skillBaseValues = {},
  maxItems = 5,
  editable = true,
  className,
  viewMode = "print",
  translateWeapon = (id) => id,
  translateSkill = (id) => id,
  damageBonus,
  display,
}: WeaponListInputProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const rollContext = useRollOptional();
  const { t } = useSchemaI18n();
  const difficultySupported = useDifficultySupported();

  // 根據武器技能 ID 查找對應的技能值
  const getSkillValue = React.useCallback(
    (skillId: string): number | undefined => {
      if (!skillId) return undefined;

      // Helper to get skill value from SkillItemData
      const getValueFromSkill = (skill: SkillItemData): number => {
        // value is the trained value, baseValue is the default
        if (skill.value !== undefined && skill.value > 0) {
          return skill.value;
        }
        // baseValue might be number or formula string
        if (typeof skill.baseValue === "number") {
          return skill.baseValue;
        }
        // Fall back to skillBaseValues map
        return skillBaseValues[skill.id] ?? 0;
      };

      // 1. 直接用技能 ID 查找（如 "fighting:brawl", "firearms:handgun"）
      const exactMatch = skills.find((s) => s.id === skillId);
      if (exactMatch) {
        return getValueFromSkill(exactMatch);
      }

      // 2. 嘗試查找專門技能格式的變體
      // 武器可能使用 "fighting:brawl"，但角色卡可能存的是 "fighting[0]" 並填了 brawl
      const parentSkillId = skillId.split(":")[0];
      const specializationName = skillId.split(":")[1];

      if (parentSkillId && specializationName) {
        // 找所有父技能的空白格（如 fighting[0], fighting[1]）
        const blankSlotMatch = skills.find((s) => {
          if (!s.id.startsWith(parentSkillId + "[")) return false;
          // Check if the specializationName matches
          if (
            s.specializationName?.toLowerCase() ===
            specializationName.toLowerCase()
          ) {
            return true;
          }
          // Check if the skill name matches (some skills use name for display)
          if (
            s.name?.toLowerCase().includes(specializationName.toLowerCase())
          ) {
            return true;
          }
          return false;
        });

        if (blankSlotMatch) {
          return getValueFromSkill(blankSlotMatch);
        }

        // 找父技能本身
        const parentSkill = skills.find((s) => s.id === parentSkillId);
        if (parentSkill) {
          return getValueFromSkill(parentSkill);
        }
      }

      // 3. 如果角色沒有此技能，使用基礎值
      if (skillBaseValues[skillId] !== undefined) {
        return skillBaseValues[skillId];
      }

      // 4. 嘗試匹配父技能的基礎值
      if (parentSkillId && parentSkillId !== skillId) {
        if (skillBaseValues[parentSkillId] !== undefined) {
          return skillBaseValues[parentSkillId];
        }
      }

      return undefined;
    },
    [skills, skillBaseValues],
  );

  const handleWeaponChange = React.useCallback(
    (
      weaponId: string,
      field: keyof WeaponItemData,
      value: unknown,
    ) => {
      if (!onWeaponsChange) return;
      const normalizedValue =
        field === "damage" && typeof value === "string"
          ? normalizeWeaponDamageInput(value)
          : value;
      const newWeapons = weapons.map((w) =>
        w.id === weaponId ? { ...w, [field]: normalizedValue } : w,
      );
      onWeaponsChange(newWeapons);
    },
    [onWeaponsChange, weapons],
  );

  const handleAddWeapon = (option?: WeaponOption) => {
    if (!onWeaponsChange) return;
    if (weapons.length >= maxItems) return;

    const newWeapon: WeaponItemData = option
      ? {
          id: `weapon_${Date.now()}`,
          // An Extreme hit reads impaling from the catalog weapon
          catalogId: option.id,
          name: translateWeapon(option.id),
          skill: option.skill,
          damage: option.damageEffect
            ? `${option.damage}+${option.damageEffect}`
            : option.damage,
          range: option.rangeUnit
            ? `${option.range}${option.rangeUnit}`
            : option.range,
          attacks: option.attacks,
          ammo: option.ammo,
          malfunction: option.malfunction,
        }
      : {
          id: `weapon_${Date.now()}`,
          name: "",
          skill: "",
          damage: "",
          range: "",
          attacks: "1",
          ammo: "-",
        };

    onWeaponsChange([...weapons, newWeapon]);
    setDialogOpen(false);
    setSearchTerm("");
  };

  const handleRemoveWeapon = (weaponId: string) => {
    if (!onWeaponsChange) return;
    const nextWeapons = [...weapons];
    const removeIndex = nextWeapons.findIndex((weapon) => weapon.id === weaponId);
    if (removeIndex < 0) return;
    // Use array splice semantics so following rows shift up naturally.
    nextWeapons.splice(removeIndex, 1);
    onWeaponsChange(nextWeapons);
  };

  const canAdd = editable && weapons.length < maxItems;

  const { handleWeaponRoll, handleDamageRoll } = useWeaponRolls({
    rollContext, t, translateSkill, damageBonus,
  });

  // 過濾武器選項
  const filteredOptions = weaponOptions.filter((opt) => {
    const weaponName = translateWeapon(opt.id).toLowerCase();
    const skillName = translateSkill(opt.skill).toLowerCase();
    const search = searchTerm.toLowerCase();
    return (
      weaponName.includes(search) ||
      skillName.includes(search) ||
      opt.id.toLowerCase().includes(search)
    );
  });

  const isWeb = viewMode === "web";
  const showWeaponCards = display === "cards";
  const invalidDamageById = React.useMemo(() => {
    const map = new Map<string, boolean>();
    for (const weapon of weapons) {
      map.set(weapon.id, !isWeaponDamageSyntaxValid(weapon.damage));
    }
    return map;
  }, [weapons]);
  // 以下是列印版面的表格；網頁版走 WeaponTable
  const gridColumns =
    "minmax(60px, 1fr) 75px 28px 28px 28px 75px 45px 28px 45px 28px";
  const headerClassName =
    "grid font-bold bg-muted border border-foreground print:border-black text-3xs";
  const rowClassName =
    "relative grid border-x border-b border-foreground print:border-black group text-3xs h-5";
  const emptyRowClassName =
    "grid border-x border-b border-foreground print:border-black text-3xs h-5";
  const cellPaddingClass = "px-1 py-0.5";
  const columns = useWeaponRowEditors({
    t, cellPaddingClass, editable, getSkillValue, handleWeaponRoll, handleDamageRoll,
    translateSkill, handleWeaponChange, invalidDamageById, rollContext, difficultySupported,
  });

  return (
    <div className={className}>
      <div>
        {showWeaponCards ? (
          <WeaponCards
            weapons={weapons}
            canRoll={!!rollContext}
            editable={editable}
            damageBonus={damageBonus}
            getSkillValue={getSkillValue}
            translateSkill={translateSkill}
            onHit={(weapon, skillValue, payload) =>
              handleWeaponRoll(weapon, skillValue, payload)
            }
            onDamage={handleDamageRoll}
            onRemove={handleRemoveWeapon}
          />
        ) : isWeb ? (
          <WeaponTable
            weapons={weapons}
            canRoll={!!rollContext}
            editable={editable}
            damageBonus={damageBonus}
            invalidDamageById={invalidDamageById}
            getSkillValue={getSkillValue}
            translateSkill={translateSkill}
            onFieldChange={handleWeaponChange}
            onHit={(weapon, skillValue, payload) =>
              handleWeaponRoll(weapon, skillValue, payload)
            }
            onDamage={handleDamageRoll}
            onRemove={handleRemoveWeapon}
          />
        ) : (
        <ResponsiveDataTable
          rows={weapons}
          columns={columns}
          getRowKey={(weapon) => weapon.id}
          mode="table"
          tableGridTemplateColumns={gridColumns}
          tableClassName=""
          headerClassName={headerClassName}
          rowClassName={rowClassName}
          renderRowOverlay={(weapon) =>
            editable ? (
              <button
                type="button"
                aria-label={t("delete")}
                onClick={() => handleRemoveWeapon(weapon.id)}
                className={cn(
                  "absolute right-0 top-1/2 z-20 -translate-y-1/2 rounded-full border border-border bg-background/95 p-1 text-muted-foreground shadow-sm transition-opacity",
                  "reveal-control hover:text-destructive group-hover:opacity-100 print:hidden",
                )}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null
          }
          emptyRowCount={Math.max(0, maxItems - weapons.length)}
          renderEmptyRow={(i) => (
            <div
              key={`empty-${i}`}
              className={emptyRowClassName}
              style={{ gridTemplateColumns: gridColumns }}
            >
              {columns.map((column, colIndex) => (
                <div
                  key={`${column.id}-${i}`}
                  className={cn(
                    colIndex < columns.length - 1 && "border-r border-border",
                    cellPaddingClass,
                  )}
                />
              ))}
            </div>
          )}
        />
        )}

        {/* 新增武器按鈕 */}
        {canAdd && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex items-center gap-1 px-2 py-1 text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors print:hidden",
                  isWeb ? "text-sm" : "text-3xs",
                )}
              >
                <Plus className="w-3 h-3" />
                <span>{t("weaponList.addWeapon")}</span>
              </button>
            </DialogTrigger>
            <DialogContent size="reading" className="flex flex-col overflow-hidden">
              <DialogHeader>
                <DialogTitle>{t("weaponList.addWeapon")}</DialogTitle>
                <DialogDescription className="sr-only">
                  {t("weaponList.addWeapon")}
                </DialogDescription>
              </DialogHeader>

              {/* 搜尋框 */}
              <div className="flex items-center gap-2 px-2 py-1.5 border border-border rounded-md">
                <Search className="w-4 h-4 text-muted-foreground" />
                <ImeTextInput
                  type="text"
                  autoComplete="off"
                  value={searchTerm}
                  onValueChange={setSearchTerm}
                  placeholder={t("weaponList.searchWeapon")}
                  className="flex-1 text-sm outline-none"
                />
              </div>

              {/* 武器列表 */}
              <div className="flex-1 overflow-y-auto">
                {/* 自訂選項 */}
                <button
                  type="button"
                  onClick={() => handleAddWeapon()}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-muted border-b border-border font-medium text-muted-foreground"
                >
                  + {t("weaponList.customWeapon")}
                </button>

                {filteredOptions.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAddWeapon(opt)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-muted border-b border-border"
                  >
                    <div className="font-medium">{translateWeapon(opt.id)}</div>
                    <div className="text-muted-foreground text-xs">
                      {translateSkill(opt.skill)} | {opt.damage} | {opt.range}
                    </div>
                  </button>
                ))}

                {filteredOptions.length === 0 && searchTerm && (
                  <div className="px-3 py-4 text-sm text-muted-foreground text-center">
                    {t("weaponList.noResults")}
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
