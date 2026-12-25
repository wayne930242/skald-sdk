"use client";

import * as React from "react";
import type { CocWeaponListField } from "@skald/types/schema";
import {
  useSchema,
  useFieldValue,
  useFieldSetter,
  useDerivedFormulaValue,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { WeaponListInput, type WeaponItemData } from "../weapons/weapon-list-input";
import type { SkillItemData, WeaponOption } from "@skald/system-coc7e/public/types";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useFieldDisplay } from "@skald/sheet-sdk/modules/character/ui/renderer/field-display";
import { useSheetMode } from "@skald/sheet-sdk/modules/character/ui/renderer/sheet-mode";
import { useSystemOptional } from "@skald/sheet-sdk/components/providers";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import {
  translateSchemaKey,
  translateSkillId,
} from "@skald/sheet-sdk/lib/i18n/schema-key-helpers";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";

export function CocWeaponListFieldRenderer({
  field,
}: FieldRendererProps<CocWeaponListField>) {
  const weaponsData = useFieldValue<WeaponItemData[]>(field.id);
  const skillsData = useFieldValue<SkillItemData[]>("skills");
  const persistedDamageBonus = useFieldValue<string | number>("damageBonus");
  const setValue = useFieldSetter();
  const { editable, viewMode } = useSchema();
  const { t } = useSchemaI18n();
  const system = useSystemOptional();
  const computedDamageBonus = useDerivedFormulaValue("damageBonus")?.value;
  const display = useFieldDisplay();
  const mode = useSheetMode();

  const damageBonus =
    (typeof computedDamageBonus === "string" ||
      typeof computedDamageBonus === "number") &&
    computedDamageBonus !== ""
      ? computedDamageBonus
      : persistedDamageBonus;

  // Weapon catalogue of the System the sheet belongs to: its `skill` ids
  // differ between CoC 7e family members (submachine guns).
  const weaponData = useCoc7eFamilyData().weapons;
  const weaponOptions: WeaponOption[] = React.useMemo(() => {
    return weaponData.filter(
      (weapon) => weapon.skill !== "" || weapon.damage !== "",
    );
  }, [weaponData]);

  // 從 skills-master 的 specializations 中獲取所有專門技能的基礎值
  const skillBaseValues = React.useMemo(() => {
    const baseValues: Record<string, number> = {};

    // 1. 從 system 的 specializations 獲取所有專門技能的基礎值
    const skillsMaster = system?.getSkillsMaster();
    if (skillsMaster?.specializations) {
      for (const group of skillsMaster.specializations) {
        // 每個專門技能的基礎值（如 fighting:brawl, firearms:handgun）
        for (const option of group.options) {
          if (typeof option.baseValue === "number") {
            baseValues[option.id] = option.baseValue;
          }
        }
      }
    }

    // 2. 從角色卡上的技能覆蓋（這些可能有更新的值）
    if (skillsData) {
      for (const skill of skillsData) {
        // baseValue can be number or string (formula), convert to number
        const value =
          typeof skill.baseValue === "number"
            ? skill.baseValue
            : parseInt(String(skill.baseValue), 10) || 0;
        if (value > 0) {
          baseValues[skill.id] = value;
        }
      }
    }

    return baseValues;
  }, [skillsData, system]);

  const weapons = weaponsData || [];
  const skills = skillsData || [];

  const handleWeaponsChange = (newWeapons: WeaponItemData[]) => {
    setValue(field.id, newWeapons);
  };

  // Translation functions
  const translateWeapon = React.useCallback(
    (weaponId: string): string => {
      return translateSchemaKey(t, `weapon.${weaponId}`, weaponId);
    },
    [t],
  );

  const translateSkill = React.useCallback(
    (skillId: string): string => {
      // Handle nested skill IDs like "fighting:brawl" -> try full id then parent id
      const name = translateSkillId(t, skillId);
      if (name !== skillId) return name;

      const parentId = skillId.split(":")[0];
      if (parentId !== skillId) {
        const parentName = translateSkillId(t, parentId);
        if (parentName !== parentId) return parentName;
      }

      return skillId;
    },
    [t],
  );

  return (
    <WeaponListInput
      weapons={weapons}
      onWeaponsChange={handleWeaponsChange}
      weaponOptions={weaponOptions}
      skills={skills}
      skillBaseValues={skillBaseValues}
      maxItems={field.maxItems || 5}
      editable={editable}
      viewMode={viewMode}
      translateWeapon={translateWeapon}
      translateSkill={translateSkill}
      damageBonus={damageBonus}
      // views.web 的 display: "cards" 是遊玩用的呈現；編輯模式要改欄位，
      // 回到可編輯的表格。
      display={display === "cards" && mode !== "edit" ? "cards" : undefined}
    />
  );
}
