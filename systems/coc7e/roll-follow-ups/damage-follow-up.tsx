"use client";

import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import type { RollFollowUpCharacter, RollFollowUpProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { planDamage, planMajorWoundConResult, type DamagePlan, type HpWrites } from "../domain/play/damage";
import { COC_PLAY_PATHS as paths } from "../domain/play/paths";
import { liveData } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/live-sheet";
import { readCocSheet } from "./model";
import { ACTION_BUTTON_CLASS, AppliedRow, PromptBox, SUCCESS_LEVELS, useAppliedChanges, useBusy, useFollowUpState } from "./shared";

const FLAGS = ["majorWound", "unconscious", "dying"] as const;

interface Taken {
  plan: DamagePlan;
  before: number;
}

interface ConRoll {
  roll: number;
  passed: boolean;
}

/**
 * After a damage roll (in the result card): one tap takes the damage on the sheet's
 * HP at once, with an undo and a chat line. A single hit of half max HP or more marks a major wound
 * and asks for CON; HP 0 knocks out, or with a major wound leaves them dying (CON every round). The
 * roll is the investigator's own weapon too, which hurts the target, so taking it is the player's tap.
 */
export function DamageFollowUp({
  result,
  character,
  system,
  roll,
  note,
  state,
  updateState,
}: RollFollowUpProps & { character: RollFollowUpCharacter }) {
  const t = useTranslations("cocFollowUp");
  // Kept in the desk's state for this result: a reopened card shows the damage taken, not the tap again
  const store = { state, updateState };
  const { busy, run } = useBusy(store);
  const applied = useAppliedChanges(character, store);
  const [taken, setTaken] = useFollowUpState<Taken | null>(store, "taken", null);
  const [majorCon, setMajorCon] = useFollowUpState<ConRoll | null>(store, "majorCon", null);
  const [dyingCon, setDyingCon] = useFollowUpState<ConRoll | null>(store, "dyingCon", null);
  const damage = Math.max(0, Math.trunc(result.total));
  const flagLabels = (writes: HpWrites) =>
    FLAGS.filter((flag) => writes[flag] === true).map((flag) => t(`status.${flag}`)).join("、");

  const take = () =>
    run(async () => {
      const sheet = readCocSheet(system, liveData(character));
      const plan = planDamage(sheet.hp, damage);
      if (!(await applied.apply(plan.writes)) && character.writable) return;
      setTaken({ plan, before: sheet.hp.current });
      const after = plan.writes[paths.hpCurrent];
      if (!character.writable) return;
      if (typeof after === "number") {
        await note({ label: t("chat.hp", { before: sheet.hp.current, after }), value: after });
      }
      const flags = flagLabels(plan.writes);
      if (flags) await note({ label: t("chat.flags", { label: t("chat.damage"), flags }), value: after ?? sheet.hp.current });
    });

  const rollCon = (label: string, onResult: (con: ConRoll) => Promise<void> | void) =>
    run(async () => {
      const sheet = readCocSheet(system, character.data);
      const rolled = await roll({
        expression: "coc7:1d100<={{@target}}",
        context: { target: sheet.con },
        label,
      });
      if (!rolled || rolled.followUpAlreadyPosted) return;
      await onResult({ roll: rolled.total, passed: !!rolled.successLevel && SUCCESS_LEVELS.has(rolled.successLevel) });
    });

  const undo = () =>
    run(async () => {
      if (!taken) return;
      const after = taken.plan.writes[paths.hpCurrent];
      if (!(await applied.undo())) return;
      if (typeof after === "number") {
        await note({ label: t("chat.undoHp", { before: taken.before, after }), value: taken.before });
      }
    });

  if (!taken) {
    return (
      <div className="space-y-2" data-coc-damage-follow-up>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !character.writable}
          onClick={() => void take()}
          className={ACTION_BUTTON_CLASS}
          data-coc-take-damage
        >
          {t("hp.takeDamage", { amount: damage })}
        </Button>
        <p className="text-xs text-muted-foreground">
          {character.writable ? t("hp.notes") : t("notWritable")}
        </p>
      </div>
    );
  }

  const { plan } = taken;
  const after = plan.writes[paths.hpCurrent] ?? taken.before;
  const has = (kind: DamagePlan["prompts"][number]["kind"]) => plan.prompts.some((prompt) => prompt.kind === kind);
  const sheet = readCocSheet(system, character.data);

  return (
    <div className="space-y-3" data-coc-damage-follow-up>
      <AppliedRow
        title={t("hp.rollLabel") + ` ${damage}`}
        detail={t("hp.result", { before: taken.before, after })}
        undone={applied.undone}
        canUndo={applied.changes.length > 0}
        onUndo={() => void undo()}
      />
      {has("major-wound-con") && !applied.undone && (
        <PromptBox title={t("hp.majorTitle", { amount: damage, threshold: plan.majorWoundThreshold })} data-coc-major-wound>
          <p className="text-sm">{t("hp.majorBody")}</p>
          {majorCon ? (
            <p className="text-sm font-semibold tabular-nums">
              {t(majorCon.passed ? "hp.conPassed" : "hp.conFailed", { roll: majorCon.roll })}
            </p>
          ) : (
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void rollCon(t("hp.conLabel"), async (con) => {
                  await applied.apply(planMajorWoundConResult(con.passed));
                  setMajorCon(con);
                  if (!con.passed && character.writable) {
                    await note({ label: t("chat.flags", { label: t("chat.damage"), flags: t("status.unconscious") }), value: after });
                  }
                })
              }
              className={ACTION_BUTTON_CLASS}
              data-coc-roll-con
            >
              {t("hp.rollCon", { value: sheet.con })}
            </Button>
          )}
        </PromptBox>
      )}
      {has("dying-con") && !applied.undone && (
        <PromptBox tone="risk" title={t("hp.dyingTitle")} data-coc-dying>
          <p className="text-sm">{t("hp.dyingBody")}</p>
          {dyingCon ? (
            <p className="text-sm font-semibold tabular-nums">
              {t(dyingCon.passed ? "hp.dyingPassed" : "hp.dyingFailed", { roll: dyingCon.roll })}
            </p>
          ) : (
            <Button
              type="button"
              disabled={busy}
              onClick={() => void rollCon(t("hp.dyingLabel"), (con) => setDyingCon(con))}
              className={ACTION_BUTTON_CLASS}
            >
              {t("hp.rollCon", { value: sheet.con })}
            </Button>
          )}
        </PromptBox>
      )}
      {plan.writes.unconscious === true && !has("dying-con") && !applied.undone && (
        <p className="text-xs font-semibold text-red-700 dark:text-red-300">{t("hp.unconscious")}</p>
      )}
      <p className="text-xs text-muted-foreground">{t("hp.notes")}</p>
    </div>
  );
}
