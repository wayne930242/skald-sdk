"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { hostEditionFollowUps } from "./host-edition";
import { SanLossForm } from "./san-loss-form";
import type { RollFollowUpCharacter, RollFollowUpProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { COC7E_CLASSIC_SLUG } from "@skald/types/system";
import { parseBoundedDice } from "@skald/dice";
import { playSkillValue } from "../domain/play/improvement";
import {
  isMythosSkill,
  nextMythosAward,
  parseBackfillAmount,
  parseSanLoss,
  planSanIntResult,
  planSanLoss,
  type SanIntPrompt,
  type SanLossPlan,
  type SanOutcome,
  type SanPrompt,
  type SanState,
  type SanWrites,
} from "../domain/play/san-loss";
import { COC_PLAY_PATHS as paths } from "../domain/play/paths";
import { liveData } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/live-sheet";
import { readCocSheet, maxFaces, rollExpression } from "./model";
import { clearSanFlash, showSanFlash } from "./san-flash";
import { SAN_SEED_KEYS } from "./san-seed";
import { ACTION_BUTTON_CLASS, AppliedRow, PromptBox, SUCCESS_LEVELS, useAppliedChanges, useBusy, useFollowUpState } from "./shared";

const FLAG_KEYS: readonly string[] = [...(hostEditionFollowUps?.flags ?? []), "tempInsane", "permInsane", paths.indefinite];

interface LossResult {
  /** The dice rolled for the loss; absent for a fixed loss. */
  dice?: string;
  rolled: number;
  recordOnly?: boolean;
  plan: SanLossPlan;
  sanBefore: number;
}

interface IntResult {
  roll: number;
  /** The INT rolled against; absent on a result kept from before it was recorded. */
  target?: number;
  success: boolean;
  prompts: SanPrompt[];
}

/**
 * After a SAN check (in the result card): pick the loss, roll it as a new roll, and
 * apply it to SAN at once with an undo and a chat line. A loss at the threshold asks for INT; the
 * INT roll marks what the edition says (classic: temporary insanity, with its bout of madness). A fumble loses the maximum.
 */
export function SanFollowUp({
  character,
  system,
  roll,
  note,
  balanceNote = note,
  outcome,
  state,
  updateState,
  carriedTo,
}: Pick<RollFollowUpProps, "system" | "roll" | "state" | "updateState"> & {
  note?: RollFollowUpProps["note"];
  /** Outside a roll only a change to current SAN (or its undo) is announced. */
  balanceNote?: RollFollowUpProps["note"];
  character: RollFollowUpCharacter;
  outcome: SanOutcome | "unrolled";
  /** Shown on a newer result's card: claiming the loss records that card. */
  carriedTo?: string;
}) {
  const t = useTranslations("cocFollowUp");
  // Kept in the desk's state for this result: a reopened card shows the applied loss, not the roll again
  const store = { state, updateState };
  const { busy, run } = useBusy(store);
  const applied = useAppliedChanges(character, store);
  const [success, setSuccess] = useFollowUpState(store, SAN_SEED_KEYS.success, "");
  const [failure, setFailure] = useFollowUpState(store, SAN_SEED_KEYS.failure, "");
  const [mythos, setMythos] = useFollowUpState(store, SAN_SEED_KEYS.mythos, false);
  const [loss] = useFollowUpState<LossResult | null>(store, "loss", null);
  const deferred = state[SAN_SEED_KEYS.deferred] === true;
  const manual = outcome === "unrolled";
  const [byAmount, setByAmount] = useFollowUpState(store, "byAmount", deferred || manual);
  const [deduct, setDeduct] = useFollowUpState(store, "deduct", !manual);
  const [amountText, setAmountText] = useFollowUpState(store, "amountText", "");
  const amount = parseBackfillAmount(amountText);
  const [int, setInt] = useFollowUpState<IntResult | null>(store, "int", null);
  const [rounds, setRounds] = useFollowUpState<number | null>(store, "rounds", null);
  const [mythosGain, setMythosGain] = useFollowUpState<{ before: number; after: number } | null>(store, "mythosGain", null);
  const trackMythos = (state: SanState, writes: SanWrites) => {
    const before = state.skills.find((skill) => isMythosSkill(skill.id));
    const after = writes.skills?.find((skill) => isMythosSkill(skill.id));
    if (after) {
      setMythosGain((gain) => ({ before: gain?.before ?? (before ? playSkillValue(before) : 0), after: after.value ?? 0 }));
    }
  };

  const pair = parseSanLoss(`${success}/${failure}`);
  const pairText = `${success.trim().toUpperCase()}/${failure.trim().toUpperCase()}`;
  const { slug, san } = readCocSheet(system, character.data);
  const host = slug === COC7E_CLASSIC_SLUG ? null : hostEditionFollowUps;
  const statusLabels = (writes: SanWrites) =>
    FLAG_KEYS.filter((key) => (writes as Record<string, unknown>)[key] === true)
      .map((key) => t(`status.${key === paths.indefinite ? "indefinite" : key}`))
      .join("、");

  const resolveLoss = async (): Promise<{ rolled: number; diceText?: string } | undefined> => {
    if (!pair || outcome === "unrolled") return;
    const text = outcome === "success" ? success : failure;
    const dice = outcome === "success" ? pair.success : pair.failure;
    if (dice.dice.length === 0) return { rolled: dice.constant };
    const diceText = text.trim().toUpperCase();
    if (outcome === "fumble") {
      const faces = maxFaces(text);
      if (!faces) return;
      await roll({ expression: rollExpression(text), label: t("san.fumbleLabel", { pair: pairText }), fixedDice: faces });
      return { rolled: dice.max, diceText };
    }
    const lossRoll = await roll({ expression: rollExpression(text),
      label: t("san.rollLabel", { outcome: t(`san.outcome.${outcome}`), pair: pairText }) });
    if (lossRoll && !lossRoll.followUpAlreadyPosted) return { rolled: Math.max(0, lossRoll.total), diceText };
  };

  const rollLoss = (backfilled?: number) =>
    run(async () => {
      const result = backfilled === undefined ? await resolveLoss() : { rolled: backfilled, diceText: undefined };
      if (!result) return;
      const { rolled, diceText } = result;
      // The sheet as it is now: another SAN check may have applied its loss while this one rolled
      const sheet = readCocSheet(system, liveData(character));
      const recordOnly = backfilled !== undefined && !deduct;
      const plan = planSanLoss(sheet.sanEdition, sheet.san, {
        at: new Date().toISOString(),
        amount: rolled,
        outcome,
        mythosSource: mythos,
        recordOnly,
      });
      if (!(await applied.apply(plan.writes))) {
        if (character.writable) return;
      }
      updateState((current) => ({
        ...current,
        loss: { dice: diceText, rolled, plan, recordOnly, sanBefore: sheet.san.current } satisfies LossResult,
        ...(carriedTo && { [SAN_SEED_KEYS.carriedTo]: carriedTo }),
      }));
      trackMythos(sheet.san, plan.writes);
      const after = plan.writes[paths.sanCurrent];
      if (character.writable && typeof after === "number") {
        await balanceNote?.({ label: t("chat.san", { before: sheet.san.current, after }), value: after });
      } else if (character.writable && recordOnly && plan.amount > 0) {
        await note?.({ label: t("san.recorded", { amount: plan.amount }), value: plan.amount });
      }
      const flags = statusLabels(plan.writes);
      if (character.writable && flags) {
        await note?.({ label: t("chat.flags", { label: t("chat.sanCheck"), flags }), value: after ?? sheet.san.current });
      }
    });

  const rollInt = (prompt: SanIntPrompt) =>
    run(async () => {
      const sheet = readCocSheet(system, character.data);
      const intRoll = await roll({
        expression: "coc7:1d100<={{@target}}",
        context: { target: sheet.int },
        label: t("san.intLabel", { amount: loss?.plan.amount ?? 0 }),
      });
      if (!intRoll || intRoll.followUpAlreadyPosted) return;
      const passed = !!intRoll.successLevel && SUCCESS_LEVELS.has(intRoll.successLevel);
      const state = readCocSheet(system, liveData(character)).san;
      const plan = planSanIntResult(prompt, state, passed);
      if (!(await applied.apply(plan.writes)) && character.writable) return;
      trackMythos(state, plan.writes);
      setInt({ roll: intRoll.total, target: sheet.int, success: passed, prompts: plan.prompts });
      const flags = statusLabels(plan.writes);
      if (character.writable && flags) {
        await note?.({ label: t("chat.flags", { label: t("chat.sanCheck"), flags }), value: sheet.san.current });
      }
    });

  const rollRounds = (label: string) =>
    run(async () => {
      const rolled = await roll({ expression: "1d10", label });
      if (rolled && !rolled.followUpAlreadyPosted) setRounds(rolled.total);
    });

  const undo = () =>
    run(async () => {
      if (!loss) return;
      const after = loss.plan.writes[paths.sanCurrent];
      if (!(await applied.undo())) return;
      if (typeof after === "number") {
        await balanceNote?.({ label: t("chat.undoSan", { before: loss.sanBefore, after }), value: loss.sanBefore });
      } else if (loss.recordOnly) {
        await note?.({ label: t("san.undoRecorded", { amount: loss.plan.amount }), value: loss.plan.amount });
      }
    });

  // A check from the play view's SAN check sheet carries its loss: roll and apply it
  // once, at once. A viewer who may not write gets the picked loss and the button instead.
  const auto = state[SAN_SEED_KEYS.auto] === true;
  const hasLoss = loss !== null;
  useEffect(() => {
    if (!auto || hasLoss || !character.writable) return;
    let mine = false;
    updateState((current) => {
      if (current[SAN_SEED_KEYS.auto] !== true) return current;
      mine = true;
      return { ...current, [SAN_SEED_KEYS.auto]: false, ...(carriedTo && { [SAN_SEED_KEYS.carriedTo]: carriedTo }) };
    });
    if (mine) void rollLoss();
    // rollLoss reads this render's loss; it runs once, when the seeded result first shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, hasLoss, character.writable, updateState, carriedTo]);

  // The SAN tile carries the applied loss while this result's loss stands
  const flashOwner = useRef({}).current;
  const appliedAfter = loss?.plan.writes[paths.sanCurrent];
  const flashAmount = loss ? loss.sanBefore - (typeof appliedAfter === "number" ? appliedAfter : loss.sanBefore) : 0;
  const flashing = !applied.undone && typeof appliedAfter === "number" && flashAmount > 0;
  useEffect(() => {
    if (!flashing || typeof appliedAfter !== "number") return;
    showSanFlash({ owner: flashOwner, characterId: character.id, amount: flashAmount, after: appliedAfter });
    return () => clearSanFlash(flashOwner);
  }, [flashing, flashOwner, character.id, flashAmount, appliedAfter]);

  if (!loss) {
    const chosen = outcome === "success" ? success : failure;
    const chosenDice = parseBoundedDice(chosen);
    const blank = success.trim() === "" && failure.trim() === "";
    const action = blank
      ? t("san.pickLoss")
      : !pair || !chosenDice
      ? t("san.invalid")
      : outcome === "fumble"
        ? t("san.applyMax", { amount: pair.failure.max })
        : chosenDice.dice.length === 0
          ? t("san.applyLoss", { amount: chosenDice.constant })
          : t("san.rollLoss", { dice: chosen.trim().toUpperCase() });
    return (
      <div className="space-y-3" data-coc-san-follow-up>
        {!host?.fixedLoss(state) && <SanLossForm award={nextMythosAward(san.mythosShocks)} {...{ slug, success, failure, mythos, setSuccess, setFailure, setMythos }} valid={!!pair || blank}
          backfill={byAmount ? { text: amountText, change: setAmountText, deduct, setDeduct } : undefined} />}
        <Button
          type="button"
          disabled={busy || (byAmount ? amount === null : !pair || !chosenDice)}
          onClick={() => { if (!byAmount) void rollLoss(); else if (amount !== null) void rollLoss(amount); }}
          className={ACTION_BUTTON_CLASS}
          data-coc-san-roll-loss
        >
          {byAmount ? t(manual ? "san.record" : "san.backfill") : action}
        </Button>
        {deferred && !manual && <Button type="button" variant="ghost" disabled={busy} onClick={() => setByAmount(!byAmount)}>
          {t(byAmount ? "san.useDice" : "san.useAmount")}
        </Button>}
      </div>
    );
  }

  const { plan } = loss;
  const after = plan.writes[paths.sanCurrent];
  const intPrompt = plan.prompts.find((prompt): prompt is SanIntPrompt => prompt.kind === "int-check");
  const has = (kind: SanPrompt["kind"]) => plan.prompts.some((prompt) => prompt.kind === kind);
  const left = plan.progress.threshold - plan.progress.loss;
  const alreadyCumulative = has("indefinite-insanity") || (!!host && has(host.lastingPrompt));
  const progressLabels = host?.labels ?? { progress: "san.progressDay", progressLeft: "san.progressDayLeft" };
  const progress = t(left > 0 && !alreadyCumulative ? progressLabels.progressLeft : progressLabels.progress, { ...plan.progress, left });
  const intDone = int !== null;
  const bout = int?.prompts.find((prompt) => prompt.kind === "bout-of-madness");

  return (
    <div className="space-y-3" data-coc-san-follow-up>
      <AppliedRow
        title={loss.dice ? t("san.result", { dice: loss.dice, amount: loss.rolled }) : t("san.resultFlat", { amount: loss.rolled })}
        detail={
          !character.writable
            ? t("notWritable")
            : typeof after === "number"
              ? t("applied", { label: "SAN", before: loss.sanBefore, after })
              : loss.recordOnly && plan.amount > 0
                ? t("san.recorded", { amount: plan.amount })
              : host && plan.amount === 0 && loss.rolled > 0
                ? t(host.labels.immune)
                : t("san.noLoss")
        }
        undone={applied.undone}
        canUndo={applied.changes.length > 0}
        onUndo={() => void undo()}
      />
      {manual && !applied.undone && applied.changes.length > 0 && (
        <p className="text-sm text-muted-foreground">{t("san.undoBeforeClosing")}</p>
      )}
      {byAmount && character.writable && (applied.undone || applied.changes.length === 0) && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => {
          // The previous attempt has no outstanding writes. Start a fresh receipt for the corrected amount.
          updateState(() => ({ [SAN_SEED_KEYS.deferred]: deferred, mythos, amountText, deduct,
            ...(carriedTo && { [SAN_SEED_KEYS.carriedTo]: carriedTo }) }));
        }}>{t("san.correctAmount")}</Button>
      )}
      {mythosGain && !applied.undone && (
        <p className="text-sm text-emerald-700 tabular-nums dark:text-emerald-400">
          {t("san.mythosGain", mythosGain)}
        </p>
      )}

      {intPrompt && !applied.undone && (
        <PromptBox
          title={t(host?.labels.intTitle ?? "san.intTitleClassic", { amount: plan.amount, threshold: plan.singleLossThreshold })}
          data-coc-int-prompt
        >
          {!intDone ? (
            <>
              <p className="text-sm">{t(host?.labels.intBody ?? "san.intBodyClassic")}</p>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void rollInt(intPrompt)}
                className={ACTION_BUTTON_CLASS}
                data-coc-roll-int
              >
                {t("san.rollInt", { value: readCocSheet(system, character.data).int })}
              </Button>
            </>
          ) : int.success ? (
            <p className="text-sm">{t("san.intPassed", { roll: int.roll, target: int.target ?? readCocSheet(system, character.data).int })}</p>
          ) : (
            <p className="text-sm">{t(host?.labels.intFailed ?? "san.intFailedClassic", { roll: int.roll, target: int.target ?? readCocSheet(system, character.data).int })}</p>
          )}
        </PromptBox>
      )}

      {host && int && !applied.undone && <host.IntOutcome {...store} roll={roll} prompts={int.prompts} />}

      {bout && !applied.undone && (
        <PromptBox title={t("san.boutTitle")} data-coc-bout>
          <p className="text-sm text-emerald-700 dark:text-emerald-400">{t("san.boutApplied")}</p>
          {rounds === null ? (
            <Button
              type="button"
              disabled={busy}
              onClick={() => void rollRounds(t("san.boutLabel"))}
              className={ACTION_BUTTON_CLASS}
            >
              {t("san.rollRounds")}
            </Button>
          ) : (
            <p className="text-sm font-semibold tabular-nums">{t("san.rounds", { rounds })}</p>
          )}
        </PromptBox>
      )}

      {/* The loss's consequences and running total count only while the loss stands. */}
      {!applied.undone && (
        <div className="space-y-1 text-xs text-muted-foreground">
          {host
            ? <host.Consequences {...store} {...{ system, character, roll, outcome }} threshold={plan.progress.threshold}
                involuntary={has("involuntary-action")} prompts={plan.prompts} />
            : has("involuntary-action") && <p>{t("san.involuntary")}</p>}
          {has("indefinite-insanity") && (
            <p className="font-semibold text-red-700 dark:text-red-300">{t("san.indefinite", { threshold: plan.progress.threshold })}</p>
          )}
          {has("lost") && <p className="font-semibold text-red-700 dark:text-red-300">{t(host?.labels.zero ?? "san.permInsane")}</p>}
          <p className="tabular-nums" data-coc-san-progress>{progress}</p>
        </div>
      )}
    </div>
  );
}
