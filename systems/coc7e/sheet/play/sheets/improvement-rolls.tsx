"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { rollImprovement, type ImprovementResult } from "../../../domain/play/improvement";
import { useCocPlay } from "../play-context";

/**
 * The improvement rolls of one card, kept for the session per skill and die size: closing the sheet
 * and opening it again shows the same rolls (no reroll by cancelling), a change of how the gain is taken keeps
 * every d100, and a skill ticked or unticked meanwhile moves no other skill's dice.
 * Cleared once applied, and restored when that is undone. Every sheet that improves skills reads the same dice.
 */
type CardRolls = Map<string, Map<number, number[]>>;
const rolled = new Map<string, CardRolls>();

function diceFor(key: string, skillId: string) {
  let card = rolled.get(key);
  if (!card) rolled.set(key, (card = new Map()));
  let queues = card.get(skillId);
  if (!queues) card.set(skillId, (queues = new Map()));
  const cursors = new Map<number, number>();
  return (sides: number) => {
    const queue = queues.get(sides) ?? [];
    queues.set(sides, queue);
    const index = cursors.get(sides) ?? 0;
    cursors.set(sides, index + 1);
    while (queue.length <= index) queue.push(1 + Math.floor(Math.random() * sides));
    return queue[index];
  };
}

/** Each skill rolls from its own dice, so the results key by skill id, not position. */
function rollBySkill(slug: Parameters<typeof rollImprovement>[0], skills: Parameters<typeof rollImprovement>[1], fixedGain: boolean, key: string) {
  return skills.flatMap((skill, index) =>
    rollImprovement(slug, [skill], fixedGain, diceFor(key, skill.id)).map((result) => ({ ...result, index })),
  );
}

/** Applied: the card's dice are spent. Returns a restore for the undo (the undone rolls stand). */
export function spendImprovementRolls(key: string): () => void {
  const queues = rolled.get(key);
  rolled.delete(key);
  return () => {
    if (queues && !rolled.has(key)) rolled.set(key, queues);
  };
}

/** The card's improvement results and the labels they show. `fixedGain` counts only where the edition has one. */
export function useImprovementResults(fixedGain = false) {
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const { slug, model } = useCocPlay();
  const key = useRollOptional()?.characterId ?? "sheet";
  const results = useMemo(
    () => rollBySkill(slug, model.skillItems, fixedGain, key),
    [slug, model.skillItems, fixedGain, key],
  );
  const names = useMemo(() => new Map(model.editSkills.map((row) => [row.id, row.names[locale]])), [model.editSkills, locale]);
  return { results, names, key };
}

/** One chat line per check: every d100 goes to the table, failures too, so the Keeper sees each. */
export function useImprovementChatList() {
  const t = useTranslations("cocSheets.improvement");
  return (results: readonly ImprovementResult[], names: ReadonlyMap<string, string>) => results.map((result) => {
    const name = names.get(result.id) ?? result.id;
    return result.success
      ? t("chat.itemSuccess", { name, check: result.check, before: result.before, after: result.after })
      : t("chat.itemFailure", { name, check: result.check, before: result.before });
  });
}

export function ResultRow({ result, name, gainLabel = "row.d10" }: { result: ImprovementResult; name: string; gainLabel?: string }) {
  const t = useTranslations("cocSheets.improvement");
  const check = result.success
    ? t(result.check > result.before ? "row.success" : "row.success96", { check: result.check, before: result.before })
    : t("row.failure", { check: result.check, before: result.before });
  const gain = result.success ? t(gainLabel, { gain: result.gain }) : null;
  return (
    <li className="flex items-start justify-between gap-3 py-3" data-coc-improvement={result.id} data-success={result.success || undefined}>
      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-lg font-semibold">{name}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {[check, gain, result.sanAward > 0 ? t("row.san", { amount: result.sanAward }) : null].filter(Boolean).join(t("dot"))}
        </p>
      </div>
      <p className={cn("shrink-0 text-xl font-semibold tabular-nums", result.success ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
        {result.success ? t("row.change", { before: result.before, after: result.after }) : result.before}
      </p>
    </li>
  );
}
