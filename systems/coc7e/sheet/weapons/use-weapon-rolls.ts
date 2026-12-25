"use client";

import * as React from "react";
import type { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import type { RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import type { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { buildRollExpression } from "@skald/sheet-sdk/modules/rolls";
import type { WeaponItemData } from "./weapon-list-input";
import { bandLabels, parseWeaponDamage } from "./weapon-damage";

interface WeaponRollsInput {
  rollContext: ReturnType<typeof useRollOptional>;
  t: ReturnType<typeof useSchemaI18n>["t"];
  translateSkill: (skillId: string) => string;
  damageBonus?: string | number;
}

export function useWeaponRolls({ rollContext, t, translateSkill, damageBonus }: WeaponRollsInput) {
  // 武器擲骰處理器
  const handleWeaponRoll = React.useCallback(
    async (
      weapon: WeaponItemData,
      skillValue: number | undefined,
      payload: RollControlPayload,
    ) => {
      if (!rollContext || !skillValue) return;
      const difficulty = payload.difficulty ?? "regular";
      const expression = buildRollExpression("coc7:1d100<={{@target}}", {
        cocBonusDice: payload.bonusDice ?? 0,
        flatModifier: payload.flatModifier,
        extraDice: payload.extraDice,
      });

      await rollContext.executeRoll(
        {
          expression,
          target: "session",
        },
        { target: skillValue },
        weapon.name || translateSkill(weapon.skill) || t("weaponList.unnamedWeapon"),
        undefined,
        // 武器攻擊是戰鬥檢定，規則不給強推（`weapon:*`）
        {
          rollKey: `weapon:${weapon.id}`,
          ...(difficulty !== "regular" && { difficulty }),
          ...(payload.visibility && { visibility: payload.visibility }),
        },
      );
    },
    [rollContext, translateSkill, t],
  );

  const handleDamageRoll = React.useCallback(
    async (weapon: WeaponItemData, chosenExpression?: string) => {
      if (!rollContext) return;
      // 射程分段的傷害由使用者挑一段（chosenExpression），其餘只有單一骰式可擲
      const parsed = parseWeaponDamage(weapon.damage, damageBonus);
      const resolvedExpression =
        chosenExpression ?? (parsed?.kind === "single" ? parsed.expression : null);
      if (!resolvedExpression) return;
      const expression = buildRollExpression(resolvedExpression);
      // 射程分段的傷害把挑的那一段寫進擲骰卡標題，聊天裡看得出擲的是哪一段
      let bandSuffix = "";
      if (chosenExpression && parsed?.kind === "bands") {
        const index = parsed.expressions.indexOf(chosenExpression);
        if (index >= 0) {
          bandSuffix = ` (${bandLabels(parsed.expressions, weapon.range)[index]})`;
        }
      }
      const name =
        weapon.name || translateSkill(weapon.skill) || t("weaponList.unnamedWeapon");
      await rollContext.executeRoll(
        {
          expression,
          target: "session",
        },
        {},
        `${name} ${t("weaponList.header.damage")}${bandSuffix}`,
        undefined,
        // 傷害擲骰帶武器列的 key，擲骰台才知道這是哪把武器的傷害（受到傷害的跟進）
        { rollKey: `damage:${weapon.id}` },
      );
    },
    [rollContext, damageBonus, t, translateSkill],
  );

  return { handleWeaponRoll, handleDamageRoll };
}
