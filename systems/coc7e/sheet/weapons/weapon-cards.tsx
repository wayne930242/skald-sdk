"use client";

// 武器卡：`coc-weapon-list` 的 `display: "cards"`。
// 每張卡有名稱、技能值、技能與傷害說明，以及兩顆擲骰鈕：
// 命中擲對應技能，傷害鈕擲「DB 已換成傷害加值衍生值」的骰式。
// 這裡只負責呈現；擲骰與技能值查詢由 WeaponListInput 注入。

import { copyListSeparator } from "@skald/sheet-sdk/i18n/copy-separators";
import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import type { RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import { useDifficultySupported } from "@skald/sheet-sdk/modules/rolls/ui/hooks/use-difficulty-supported";
import {
  formatWeaponDamageLabel,
  parseWeaponDamage,
} from "@skald/system-coc7e/sheet/weapons/weapon-damage";
import type { WeaponItemData } from "./weapon-list-input";
import "./weapon-cards.css";
import { CocRollButton } from "../roll-options/coc-roll-button";

export interface WeaponCardsProps {
  weapons: WeaponItemData[];
  /** 沒有擲骰環境（例如唯讀預覽）時為 false，兩顆擲骰鈕都不顯示 */
  canRoll: boolean;
  editable: boolean;
  damageBonus?: string | number;
  getSkillValue: (skillId: string) => number | undefined;
  translateSkill: (skillId: string) => string;
  onHit: (
    weapon: WeaponItemData,
    skillValue: number,
    payload: RollControlPayload,
  ) => void | Promise<void>;
  onDamage: (weapon: WeaponItemData) => void | Promise<void>;
  onRemove: (weaponId: string) => void;
}

/** 範圍與彈藥欄位常以 "-" 表示沒有；卡片說明不顯示這種佔位 */
function meaningful(value: string | undefined): string {
  const text = (value ?? "").trim();
  return text === "-" || text === "—" ? "" : text;
}

export function WeaponCards({
  weapons,
  canRoll,
  editable,
  damageBonus,
  getSkillValue,
  translateSkill,
  onHit,
  onDamage,
  onRemove,
}: WeaponCardsProps) {
  const { t, locale } = useSchemaI18n();
  const difficultySupported = useDifficultySupported();

  if (weapons.length === 0) {
    return <p className="skald-weapon-cards-empty">{t("weaponList.cards.empty")}</p>;
  }

  return (
    <ul className="skald-weapon-cards" data-weapon-cards>
      {weapons.map((weapon) => {
        const skillName = translateSkill(weapon.skill) || weapon.skill;
        const displayName = weapon.name || skillName || t("weaponList.unnamedWeapon");
        const skillValue = getSkillValue(weapon.skill) ?? weapon.skillValue;
        const damageLabel = formatWeaponDamageLabel(weapon.damage);
        // 範圍傷害（4D6/2D6/1D6）要挑一段，卡片不處理；爆炸型（1D10/3yd）擲骰子部分
        const parsedDamage = parseWeaponDamage(weapon.damage, damageBonus);
        const damageRollable = parsedDamage?.kind === "single";
        const range = meaningful(weapon.range);
        const ammo = meaningful(weapon.ammo);

        const meta = [
          skillName,
          damageLabel && `${t("weaponList.header.damage")} ${damageLabel}`,
          range && `${t("weaponList.header.range")} ${range}`,
          ammo && `${t("weaponList.header.ammo")} ${ammo}`,
        ].filter(Boolean);

        return (
          <li key={weapon.id} className="skald-weapon-card" data-weapon-id={weapon.id}>
            <span className="skald-weapon-card-name">
              {displayName}
              {skillValue ? (
                <span className="skald-weapon-card-value">{skillValue}</span>
              ) : null}
            </span>
            <span className="skald-weapon-card-meta">{meta.join(copyListSeparator(locale))}</span>
            <span className="skald-weapon-card-actions">
              {canRoll && skillValue ? (
                <CocRollButton
                  ariaLabel={t("weaponList.cards.attackWith", { weapon: displayName })}
                  rollName={displayName}
                  targetValue={skillValue}
                  variant="inline"
                  showOnHover={false}
                  showDifficulty={difficultySupported}
                  className="print:hidden"
                  buttonClassName="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  onRoll={(payload) => onHit(weapon, skillValue, payload)}
                />
              ) : null}
              {canRoll && damageRollable ? (
                <button
                  type="button"
                  className={cn("skald-weapon-card-btn", "skald-weapon-card-damage")}
                  aria-label={t("weaponList.cards.rollDamage", { weapon: displayName })}
                  title={parsedDamage?.kind === "single" ? parsedDamage.expression : undefined}
                  onClick={() => void onDamage(weapon)}
                >
                  {damageLabel}
                </button>
              ) : null}
              {editable ? (
                <button
                  type="button"
                  className="skald-weapon-card-btn skald-weapon-card-remove"
                  aria-label={t("weaponList.cards.remove", { weapon: displayName })}
                  onClick={() => onRemove(weapon.id)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
