"use client";

import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { useRollAction } from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";
import { useFieldRollGesture } from "@skald/sheet-sdk/modules/rolls/ui/field/use-field-roll-gesture";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { COC_PLAY_PATHS as paths } from "../../../domain/play/paths";
import type { PlaySkillRow } from "../../../domain/play/play-model";
import { useCocPlay } from "../play-context";
import { useCombatLabels } from "./labels";
import { TILE } from "./weapon-card";

const LONG_PRESS = "touch-manipulation select-none [-webkit-touch-callout:none]";
const BRAWL = "fighting:brawl";
const BRAWL_DAMAGE = "1D3+DB";

/** The sheet's Fighting (Brawl): the specialization row, or a blank slot named Brawl (`fighting[0]`). */
function brawlRow(skills: readonly PlaySkillRow[]): PlaySkillRow | undefined {
  return skills.find((row) => row.id === BRAWL) ?? skills.find((row) =>
    row.id.startsWith("fighting") && row.names.en.toLowerCase().includes("brawl"));
}

/** A defense roll as the skills tab rolls the skill: same key, the improvement tick on a success. */
function DefenseTile({ row, label, rollName, children }: { row: PlaySkillRow; label: string; rollName: string; children: React.ReactNode }) {
  const { values, model, editable, setField } = useCocPlay();
  const latest = useRef(model);
  const mounted = useRef(true);
  useEffect(() => {
    latest.current = model;
  }, [model]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const tick = (improved: boolean) => {
    if (!editable) return;
    const rows = latest.current.skillItems.map((item) => (item.id === row.id ? { ...item, improved } : item));
    setField(paths.skills, toPlainJson(rows));
  };
  const action = useRollAction(values, `{{#coc[${row.value}]}}`, rollName, {
    rollKey: row.id,
    improveTarget: () => editable && row.canImprove && !row.marked
      ? { mark: () => tick(true), unmark: () => tick(false), isMounted: () => mounted.current }
      : undefined,
  });
  const { hasOptions, buttonProps, dialog } = useFieldRollGesture({ ...action, targetValue: row.value }, rollName);
  return (
    <>
      <button
        type="button"
        className={cn(TILE, "hover:bg-muted disabled:opacity-60", hasOptions && LONG_PRESS)}
        aria-label={label}
        disabled={!action.canRoll}
        {...(action.canRoll ? buttonProps : {})}
      >
        {children}
      </button>
      {dialog}
      {action.dialog}
    </>
  );
}

/** 被攻擊時: dodge and fight back (Fighting (Brawl)), and the firearms rule. */
export function DefenseCard() {
  const t = useTranslations("cocCombat");
  const { model } = useCocPlay();
  const { skillName } = useCombatLabels();
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const dodge = model.skills.find((row) => row.id === "dodge");
  const brawl = brawlRow(model.skills);
  if (!dodge && !brawl) return null;
  const brawlName = brawl ? skillName(brawl.id) : "";
  const brawlShort = brawl?.names[locale] ?? "";
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4" aria-label={t("defense")} data-coc-defense>
      <h3 className="text-sm font-semibold text-muted-foreground">{t("defense")}</h3>
      <div className="grid grid-cols-2 gap-2">
        {dodge && (
          <DefenseTile row={dodge} label={t("dodgeRoll", { value: dodge.value })} rollName={dodge.names[locale]}>
            <span className="text-xl font-semibold tabular-nums">{t("dodge", { value: dodge.value })}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t("thresholds", { hard: Math.floor(dodge.value / 2), extreme: Math.floor(dodge.value / 5) })}
            </span>
          </DefenseTile>
        )}
        {brawl && (
          <DefenseTile
            row={brawl}
            label={t("fightBackRoll", { skill: brawlShort, value: brawl.value })}
            rollName={t("fightBackName", { skill: brawlShort })}
          >
            <span className="text-xl font-semibold tabular-nums">{t("fightBack", { value: brawl.value })}</span>
            <span className="text-xs text-muted-foreground">{t("fightBackNote", { skill: brawlName, damage: BRAWL_DAMAGE })}</span>
          </DefenseTile>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t("firearmNote")}</p>
    </section>
  );
}
