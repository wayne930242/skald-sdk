"use client";

import { Fragment } from "react";
import { useTranslations } from "next-intl";
import { useRollAction } from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";
import { useRollShortcutCharacterId, useRollShortcuts } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-shortcuts";
import { useD20RollGesture } from "../d20-roll-gesture";
import { fieldRoll, usePlay, usePlayEditing } from "./play-context";
import { ABILITIES, exhaustionLevel, exhaustionRollData, num, SKILLS } from "./play-model";

type PlayRollShortcutProps = { rollKey: string; label: string; value: number } & (
  | { skill: true; peekLabel?: never }
  | { skill?: false; peekLabel: string }
);

/** One check, using the play button's d20 options and exhaustion penalty. */
function PlayRollShortcut({ rollKey, label, value, skill, peekLabel }: PlayRollShortcutProps) {
  const { values, schema } = usePlay();
  const level = exhaustionLevel(values);
  const action = useRollAction(exhaustionRollData(values, level), fieldRoll(schema, rollKey), label,
    skill ? { skillKey: rollKey } : undefined);
  const gesture = useD20RollGesture({
    d20: action.showBonusDice, rollName: label, exhaustionPenalty: 2 * level, expression: action.expression,
    roll: (adv, transform, args) => action.trigger(adv, "regular", transform, args),
  });
  const offered = action.canRoll && !action.tapOpensForm;
  useRollShortcuts(offered ? [{
    label, key: rollKey, value, peekLabel, acceptsSkillTotal: skill,
    roll: () => void action.trigger(0), adjust: gesture.openOptions,
  }] : null);
  return offered ? gesture.dialog : null;
}

/**
 * The card's ability checks and skills, offered outside the sheet whatever tab is open (a phone
 * keeps them on 技能): the chat's frequent-skill chips and the phone drawer's peek row, where the
 * six ability checks are its attribute row (PLAN D9, D&D 2024's own peek). Draws nothing; only the
 * player's own card registers (`RollShortcutScope`). A chip rolls as a tap on the card does, with
 * Exhaustion's penalty, the card's audience and 下一擲.
 */
export function PlayRollShortcuts() {
  const t = useTranslations("play");
  const tAbility = useTranslations("ability");
  const tSkill = useTranslations("skill");
  const { values } = usePlay();
  const characterId = useRollShortcutCharacterId();
  const editing = usePlayEditing();
  if (!characterId || editing) return null;
  return (
    <Fragment key={characterId}>
      {ABILITIES.map((ability) => {
        const rollKey = `${ability}Mod`;
        const value = num(values[rollKey], Number.NaN);
        if (!Number.isFinite(value)) return null;
        const name = tAbility(ability);
        return (
          <PlayRollShortcut
            key={ability}
            rollKey={rollKey}
            label={t("abilities.check", { ability: name })}
            value={value}
            peekLabel={name}
          />
        );
      })}
      {SKILLS.map(({ id }) => {
        // Formulas can arrive after the character. A missing modifier is not a zero.
        const value = num(values[id], Number.NaN);
        return Number.isFinite(value)
          ? <PlayRollShortcut key={id} skill rollKey={id} label={tSkill(id)} value={value} />
          : null;
      })}
    </Fragment>
  );
}
