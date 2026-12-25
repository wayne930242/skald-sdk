"use client";

import { useSystemOptional } from "@skald/sheet-sdk/components/providers/system-provider";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { buildRollExpression } from "@skald/sheet-sdk/modules/rolls";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { useSchema } from "../../../schema-context";
import { getLocalizedText, type MoveRollProps } from "./move-presentation";

export interface RollCondition {
  id: string;
  name: { en: string; "zh-TW": string };
  modifiers?: { moveId: string; value: number }[];
}

/** The same roll, label and optional player adjustment for move and stance chips. */
export function useMoveStatRoll(conditions?: readonly RollCondition[]): MoveRollProps {
  const { data } = useSchema();
  const { locale } = useSchemaI18n();
  const system = useSystemOptional();
  const rollContext = useRollOptional();
  const rules = system?.gameData?.gameData as { conditions?: RollCondition[] } | undefined;
  const active = data.conditions as Record<string, boolean> | undefined;

  const handleStatRoll: MoveRollProps["handleStatRoll"] = async (stat, moveId, moveName, transformExpression) => {
    if (!rollContext) return;
    const signed = (value: number) => value > 0 ? `+${value}` : `${value}`;
    let total = 0;
    const effects: string[] = [];
    for (const condition of conditions ?? rules?.conditions ?? []) {
      if (!active?.[condition.id]) continue;
      const modifier = condition.modifiers?.find(item => item.moveId === moveId);
      if (!modifier) continue;
      total += modifier.value;
      effects.push(`${getLocalizedText(condition.name, locale)} ${signed(modifier.value)}`);
    }
    const expression = buildRollExpression(`2d6+{{@${stat}}}${total ? signed(total) : ""}`);
    await rollContext.executeRoll(
      { expression: transformExpression ? transformExpression(expression) : expression },
      { [stat]: (data[stat] as number) ?? 0 },
      effects.length ? `${moveName} (${effects.join(", ")})` : moveName,
    );
  };
  return { rollContext, handleStatRoll };
}
