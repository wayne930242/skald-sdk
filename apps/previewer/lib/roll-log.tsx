"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useRoll } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { RollFollowUpSlot, useRollFollowUps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { resolveRollRuleId } from "@skald/dice";
import type { MemorySheet } from "@skald/sheet-sdk/modules/character/ui/sheet-host";
import type { LoadedSystem } from "@skald/types/system";
import type { RollResultEvent } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";

interface LoggedRoll {
  id: string;
  entry: RollResultEvent["entry"];
  label: string;
  total: number;
  detail: string;
}

const MAX_ROLLS = 50;

function describe({ entry, fieldLabel }: RollResultEvent): LoggedRoll {
  const dice = entry.rolls.length > 0 ? `[${entry.rolls.join(", ")}]` : "";
  return {
    id: entry.id,
    entry,
    label: fieldLabel || entry.label,
    total: entry.total,
    detail: [entry.notation, dice].filter(Boolean).join(" "),
  };
}

function Outcome({ label, level }: { label?: string; level?: string }) {
  const t = useTranslations("dice.successLevel");
  const text = label ?? (level && t.has(level) ? t(level) : undefined);
  return text ? <span className="block text-xs" data-roll-outcome>{text}</span> : null;
}

/** A pack's roll rules name their own outcomes; a system in this repository has its names translated. */
function packOutcome(system: LoadedSystem, { ruleId, notation, successLevel }: RollResultEvent["entry"]) {
  if (system.runtime?.builtinTemplate) return undefined;
  const rules = system.dsl?.rollRules;
  const rule = rules?.rules[ruleId ?? resolveRollRuleId(notation ?? "", rules) ?? ""];
  // A comparison only names its two sides.
  return rule && "successLevels" in rule ? rule.successLevels.find((level) => level.id === successLevel)?.label : undefined;
}

/**
 * The previewer's roll sink: every roll the sheet makes through the shared roll context lands
 * here, newest first. Under the newest one the desk holds, the system's own follow-up to that roll
 * writes to the sheet beside it; a follow-up's own dice are listed but never take its place. Nothing leaves the page.
 */
export function RollLog({ system, sheet }: { system: LoadedSystem; sheet: MemorySheet }) {
  const t = useTranslations("previewer.rollLog");
  const { onRollResult } = useRoll();
  const [rolls, setRolls] = useState<LoggedRoll[]>([]);
  useEffect(
    () => onRollResult((event) => setRolls((current) => [describe(event), ...current].slice(0, MAX_ROLLS))),
    [onRollResult],
  );

  const latest = useRollPanelStore((desk) => rolls.find((roll) => desk.results.some((result) => result.id === roll.id))?.id);
  const followUps = useRollFollowUps(system.config, rolls.length > 0);

  return (
    <aside aria-labelledby="roll-log-title" className="rounded-card border bg-card p-4 text-sm" data-roll-log>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="roll-log-title" className="font-semibold">{t("title")}</h2>
        {rolls.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setRolls([])}>
            {t("clear")}
          </Button>
        )}
      </div>
      {rolls.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ol className="space-y-2">
          {rolls.map((roll) => (
            <li key={roll.id} className="space-y-2 border-b pb-2 last:border-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{roll.label}</span>
                  {roll.detail && <span className="block text-xs text-muted-foreground">{roll.detail}</span>}
                  <Outcome label={packOutcome(system, roll.entry)} level={roll.entry.successLevel} />
                </span>
                <span className="text-lg font-semibold tabular-nums">
                  {roll.total}
                  {roll.entry.targetValue !== undefined && <span className="text-xs font-normal text-muted-foreground"> / {roll.entry.targetValue}</span>}
                </span>
              </div>
              {roll.id === latest && <RollFollowUpSlot entry={roll.entry} system={system} followUps={followUps} sheet={sheet} />}
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
