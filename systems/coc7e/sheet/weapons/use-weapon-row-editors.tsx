"use client";

import * as React from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import type { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { RollControl } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import type { ResponsiveDataTableColumn } from "@skald/sheet-sdk/modules/character/ui/fields/responsive-data-table";
import type { WeaponItemData } from "./weapon-list-input";
import type { useWeaponRolls } from "./use-weapon-rolls";
import { CocRollButton } from "../roll-options/coc-roll-button";

interface WeaponRowEditorsInput extends ReturnType<typeof useWeaponRolls> {
  t: ReturnType<typeof useSchemaI18n>["t"];
  cellPaddingClass: string;
  editable: boolean;
  getSkillValue: (skillId: string) => number | undefined;
  translateSkill: (skillId: string) => string;
  handleWeaponChange: (id: string, field: keyof WeaponItemData, value: string | number) => void;
  invalidDamageById: ReadonlyMap<string, boolean>;
  rollContext: ReturnType<typeof useRollOptional>;
  difficultySupported: boolean;
}

export function useWeaponRowEditors({
  t, cellPaddingClass, editable, getSkillValue, handleWeaponRoll, handleDamageRoll,
  translateSkill, handleWeaponChange, invalidDamageById, rollContext, difficultySupported,
}: WeaponRowEditorsInput) {
  const centerCellPaddingClass = "px-0.5 py-0.5";

  return React.useMemo<ResponsiveDataTableColumn<WeaponItemData>[]>(
    () => [
      {
        id: "weapon",
        header: t("weaponList.header.weapon"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black"),
        cellClassName: cn(cellPaddingClass, "border-r border-border"),
        renderCell: (weapon) => (
          <ImeTextInput
            type="text"
            autoComplete="off"
            value={weapon.name}
            onValueChange={(nextValue) => handleWeaponChange(weapon.id, "name", nextValue)}
            readOnly={!editable}
            className="w-full bg-transparent outline-none h-full"
            placeholder={t("weaponList.weaponNamePlaceholder")}
          />
        ),
      },
      {
        id: "skill",
        header: t("weaponList.header.skill"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black"),
        cellClassName: cn(cellPaddingClass, "border-r border-border"),
        renderCell: (weapon) => {
          const skillValue = getSkillValue(weapon.skill) ?? weapon.skillValue;
          return (
            <div className="relative group/skill flex items-center gap-1" title={weapon.skill}>
              <span className="truncate pr-6">
                {translateSkill(weapon.skill) || weapon.skill}
              </span>
              {rollContext && skillValue && (
                <CocRollButton
                  ariaLabel={t("weaponList.rollSkill", {
                    skill: translateSkill(weapon.skill),
                  })}
                  rollName={translateSkill(weapon.skill) || weapon.skill}
                  targetValue={skillValue}
                  variant="inline"
                  showOnHover={false}
                  showDifficulty={difficultySupported}
                  className="absolute right-1 top-1 z-10 print:hidden"
                  buttonClassName="reveal-control h-5 w-5 transition-opacity group-hover/skill:opacity-100"
                  onRoll={(payload) =>
                    handleWeaponRoll(weapon, skillValue, payload)
                  }
                />
              )}
            </div>
          );
        },
      },
      {
        id: "percent",
        header: t("weaponList.header.percent"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(centerCellPaddingClass, "border-r border-border text-center"),
        cardLabel: t("weaponList.header.percent"),
        renderCell: (weapon) => {
          const skillValue = getSkillValue(weapon.skill) ?? weapon.skillValue;
          return <span>{skillValue ?? ""}</span>;
        },
      },
      {
        id: "half",
        header: t("weaponList.header.half"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(centerCellPaddingClass, "border-r border-border text-center text-muted-foreground"),
        cardLabel: t("weaponList.header.half"),
        renderCell: (weapon) => {
          const skillValue = getSkillValue(weapon.skill) ?? weapon.skillValue;
          return <span>{skillValue ? Math.floor(skillValue / 2) : ""}</span>;
        },
      },
      {
        id: "fifth",
        header: t("weaponList.header.fifth"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(centerCellPaddingClass, "border-r border-border text-center text-muted-foreground"),
        cardLabel: t("weaponList.header.fifth"),
        renderCell: (weapon) => {
          const skillValue = getSkillValue(weapon.skill) ?? weapon.skillValue;
          return <span>{skillValue ? Math.floor(skillValue / 5) : ""}</span>;
        },
      },
      {
        id: "damage",
        header: t("weaponList.header.damage"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(cellPaddingClass, "border-r border-border"),
        cardLabel: t("weaponList.header.damage"),
        renderCell: (weapon) => (
          <div className="relative group/damage">
            <ImeTextInput
              type="text"
              autoComplete="off"
              integerArrows
              min={0}
              value={weapon.damage}
              onValueChange={(nextValue) => handleWeaponChange(weapon.id, "damage", nextValue)}
              readOnly={!editable}
              title={
                invalidDamageById.get(weapon.id)
                  ? t("weaponList.damageSyntaxInvalid")
                  : t("weaponList.damageSyntaxHint")
              }
              className={cn(
                "w-full bg-transparent pr-6 text-center outline-none",
                invalidDamageById.get(weapon.id) &&
                  "border-b border-destructive text-destructive",
              )}
            />
            {rollContext && (
              <RollControl
                ariaLabel={t("weaponList.rollSkill", {
                  skill: `${translateSkill(weapon.skill)} ${t("weaponList.header.damage")}`,
                })}
                variant="inline"
                showOnHover={false}
                className="absolute right-1 top-1 z-10 print:hidden"
                buttonClassName="reveal-control h-5 w-5 transition-opacity group-hover/damage:opacity-100"
                onRoll={async () => handleDamageRoll(weapon)}
              />
            )}
          </div>
        ),
      },
      {
        id: "range",
        header: t("weaponList.header.range"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(cellPaddingClass, "border-r border-border"),
        cardLabel: t("weaponList.header.range"),
        renderCell: (weapon) => (
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={weapon.range}
            onValueChange={(nextValue) => handleWeaponChange(weapon.id, "range", nextValue)}
            readOnly={!editable}
            className="w-full bg-transparent outline-none text-center"
          />
        ),
      },
      {
        id: "attacks",
        header: t("weaponList.header.attacks"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(cellPaddingClass, "border-r border-border"),
        cardLabel: t("weaponList.header.attacks"),
        renderCell: (weapon) => (
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={weapon.attacks}
            onValueChange={(nextValue) => handleWeaponChange(weapon.id, "attacks", nextValue)}
            readOnly={!editable}
            className="w-full bg-transparent outline-none text-center"
          />
        ),
      },
      {
        id: "ammo",
        header: t("weaponList.header.ammo"),
        headerClassName: cn(cellPaddingClass, "border-r border-foreground print:border-black text-center"),
        cellClassName: cn(cellPaddingClass, "border-r border-border"),
        cardLabel: t("weaponList.header.ammo"),
        renderCell: (weapon) => (
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={weapon.ammo}
            onValueChange={(nextValue) => handleWeaponChange(weapon.id, "ammo", nextValue)}
            readOnly={!editable}
            className="w-full bg-transparent outline-none text-center"
          />
        ),
      },
      {
        id: "malfunction",
        header: t("weaponList.header.malfunction"),
        headerClassName: cn(cellPaddingClass, "text-center"),
        cellClassName: cellPaddingClass,
        cardLabel: t("weaponList.header.malfunction"),
        renderCell: (weapon) => (
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={weapon.malfunction || ""}
            onValueChange={(nextValue) => handleWeaponChange(weapon.id, "malfunction", nextValue)}
            readOnly={!editable}
            className="w-full bg-transparent outline-none text-center"
          />
        ),
      },
    ],
    [
      t,
      cellPaddingClass,
      centerCellPaddingClass,
      editable,
      getSkillValue,
      handleWeaponRoll,
      handleDamageRoll,
      translateSkill,
      handleWeaponChange,
      invalidDamageById,
      rollContext,
      difficultySupported,
    ],
  );
}
