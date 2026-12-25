"use client";

import { copyListSeparator } from "@skald/sheet-sdk/i18n/copy-separators";
import * as React from "react";
import { toast } from "sonner";
import type { useTranslations } from "next-intl";
import type { RollConfig, RollExpressionResult } from "@skald/dice/roll-expression";
import { executeExpressionWithMacros, type MacroWrite } from "@skald/dice";
import { FormulaEvaluationError } from "@skald/dice/formula";
import type { RollSessionSender } from "../stores/roll-session-store";
import { RollDeskScope, useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { buildRollPanelEntry, type RollImproveState } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";
import { isFollowUpAlreadyPosted } from "@skald/sheet-sdk/modules/rolls/domain/roll-follow-ups";
import type { useDiceRollerStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/dice-roller-store";
import type { DiceBoxResult } from "@skald/sheet-sdk/modules/rolls/domain/dice-box-result";
import type { DiceVisibility, SuccessLevel } from "@skald/dice";
import type { useSystemOptional } from "@skald/sheet-sdk/components/providers/system-provider";
import {
  gradePool,
  poolRowFields,
  successPoolTally,
  judgePercentileCheck,
  findPostRollActions,
  resolveRollRuleId,
  decideAutoImprove,
} from "@skald/dice";
import type { RollRulesDefinition } from "@skald/dice";
import type { SkillCheckRoll, SimpleDiceRoll } from "@skald/dice";
import { nanoid } from "nanoid";
import { buildRollExpression } from "@skald/sheet-sdk/modules/rolls/domain/build-roll-expression";
import { DiceResultDisplay } from "@skald/sheet-sdk/modules/rolls/ui/dice/dice-result-display";
import { diceDispatchManager } from "@skald/sheet-sdk/modules/rolls/ui/roll-sink";
import { normalizeDiceBoxRoll } from "@skald/sheet-sdk/modules/rolls/domain/dice-box-result";
import { comparisonExtras, gradesFromTotal, refreshRollComparison, usesOptedInTotalGrades } from "@skald/sheet-sdk/modules/rolls/domain/simple-roll-extras";
import type { DiceRollerCallback, ExecuteRollOptions, RollDeliveryOutcome, RollResultListener } from "../../domain/roll-context-types";
import type { RollDeliveryState, RollPanelEntry, UnsentRoll } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";
import { fixedDiceRandom } from "../../domain/fixed-dice";
import {
  evaluateWithDSLRules,
  extractDiceNotation,
  extractSuccessLevelId,
  simpleRollNotation,
  skillCheckFaces,
  tensOfRoll,
  toToastDiceRoll,
} from "../../domain/roll-result-format";


interface ExecuteRollScope {
  globalRoll: ReturnType<typeof useDiceRollerStore.getState>["roll"];
  isRollerReady: boolean;
  /** Starts the 3D dice engine that loads when the page is idle (this roll uses virtual dice). */
  warmUpDice?: (() => void) | null;
  onDiceRoll?: DiceRollerCallback;
  isInSession: boolean;
  currentUserId: string | null;
  currentUserName: string | null;
  /** The table the roll posts to; an unsent message stays on the desk for this table only. */
  currentTableId?: string | null;
  characterId?: string;
  characterName?: string;
  onBehalf?: boolean;
  sendDiceRoll: RollSessionSender;
  locale?: string;
  t: ReturnType<typeof useTranslations<"roll">>;
  rollRules: RollRulesDefinition | undefined;
  system: ReturnType<typeof useSystemOptional>;
  listenersRef: React.RefObject<Set<RollResultListener>>;
}

/**
 * The roll `consequenceOf` names, by id: itself, or the id of this character's latest roll on the
 * desk with that `rollKey`. A key the desk no longer has names no roll in chat, so the database
 * announces a secret consequence of it.
 */
function rootIdOf(consequenceOf: string | undefined, characterId: string | undefined): string | undefined {
  const { results } = useRollPanelStore.getState();
  if (consequenceOf === undefined || results.some((entry) => entry.id === consequenceOf)) return consequenceOf;
  return results.find((entry) => entry.rollKey === consequenceOf && entry.characterId === characterId)?.id ?? consequenceOf;
}

export function useExecuteRoll({
  locale = "en",
  globalRoll,
  isRollerReady,
  warmUpDice,
  onDiceRoll,
  isInSession,
  currentUserId,
  currentUserName,
  currentTableId,
  characterId,
  characterName,
  onBehalf,
  sendDiceRoll,
  t,
  rollRules,
  system,
  listenersRef,
}: ExecuteRollScope) {
  const desk = React.useContext(RollDeskScope);
  const mounted = React.useRef(true);
  React.useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  return React.useCallback(
    async (
      config: RollConfig,
      context: Record<string, number>,
      fieldLabel?: string,
      argOverrides?: Record<string, number>,
      options?: ExecuteRollOptions,
    ): Promise<{
      result: RollExpressionResult | null;
      writes: MacroWrite[];
      /** 這一擲是強推，而資料庫說同一個目標已經被推過了（別的分頁或 Discord）；沒有送出、沒有記錄 */
      followUpAlreadyPosted?: true;
      /** The roll desk's entry of this roll. */
      entry?: RollPanelEntry;
    } | null> => {
      // The first roll before the 3D dice are ready starts them; this one rolls virtually.
      if (!isRollerReady) warmUpDice?.();
      // Determine target - default to "session" when in session, "local" otherwise
      const target = config.target ?? (isInSession ? "session" : "local");
      const expression = buildRollExpression(config.expression);
      // 桌外沒有聊天可送，對象沒有意義；桌內先用這張卡自己的預設，沒有才用擲骰台選的對象
      const visibility: DiceVisibility =
        options?.visibility ??
        (isInSession ? (desk?.audience ?? useRollPanelStore.getState().audience) : "all");
      let sentToChat = false;
      let messageId: string | undefined;
      let unsent: UnsentRoll | undefined;
      // Away from a table there is no chat: the roll is taken as rolled
      let delivery: RollDeliveryState = "accepted";
      // 聊天訊息與擲骰台的結果共用同一個 id，後續訊息（強推、花幸運）靠它指回來
      const rollId = options?.rollId ?? (options?.chatNote ? crypto.randomUUID() : nanoid());
      const isPush = options?.pushOf !== undefined;
      const successPool = options?.successPool;
      if (successPool && options?.fixedDice?.length !== successPool.dice.length) {
        throw new Error("A success pool roll shows exactly its own faces");
      }
      const poolTally = successPool ? successPoolTally(successPool) : null;
      // A delivery of the caller's own has no chat sink to fall back to: refuse before rolling
      if (options?.deliver && !(target === "session" && isInSession && currentUserId && currentUserName)) {
        throw new Error("A roll with its own delivery needs a table session");
      }

      // Execute roll to get result for comparison (needed for target value and
      // system detection). Resolves a macro reference ({{#name[args]}}) via
      // the shared interpreter if present, otherwise executes the expression
      // directly.
      let macroEval: ReturnType<typeof executeExpressionWithMacros>;
      try {
        macroEval = executeExpressionWithMacros(
          expression,
          system?.dsl?.rollMacros,
          context,
          {
            dslRollRules: rollRules,
            difficulty: options?.difficulty,
            ...(options?.fixedDice && { random: fixedDiceRandom(options.fixedDice) }),
          },
          argOverrides,
        );
      } catch (error) {
        // A reference the sheet cannot resolve (an empty or free-text damage field) is
        // an invalid expression to the player, not an uncaught rejection.
        if (!(error instanceof FormulaEvaluationError)) throw error;
        macroEval = null;
      }
      if (!macroEval) {
        toast.error(t("error.title"), {
          description: t("error.invalidExpression"),
        });
        return null;
      }
      const result = macroEval.result;
      if (successPool && result && result.rolls.some((face, index) => face !== successPool.dice[index]?.face)) {
        throw new Error("A success pool roll's expression must roll its dice in the pool's order");
      }
      if (!result) {
        // Write-only macro (no `return`) — nothing to roll/display, but the
        // writes are surfaced to the caller (write-flush isn't built yet).
        return { result: null, writes: macroEval.writes };
      }

      // Extract dice notation for the 3D dice roller from the resolved
      // (post-{{ }}-substitution, post-macro) expression — the raw
      // `expression` variable above may still be an unresolved macro
      // reference like "{{#coc[@str]}}", which extractDiceNotation can't parse.
      const resolvedExpression = result.resolvedDiceExpr ?? expression;
      const notation = extractDiceNotation(resolvedExpression);
      const graded = gradesFromTotal(rollRules, resolvedExpression, notation);
      const totalOnlyGrade = !result.pool && graded?.allSurfaces && result.targetValue === undefined;
      const optedInComparison = result.targetValue !== undefined && usesOptedInTotalGrades(rollRules, resolvedExpression);
      const gradeTotal = () => evaluateWithDSLRules(result.rolled, 0, resolvedExpression, rollRules)?.id;
      if (totalOnlyGrade) result.successLevel = gradeTotal();

      // If 3D dice roller is ready, use its result instead of pre-computed values
      // This ensures the animation and chat message show the same result
      let diceBoxResults: DiceBoxResult[] | null = null;
      const hasCocBonusDice = !!result.bonusDice && result.bonusDice !== 0;
      // A result-only roll shows faces already rolled: no new dice to animate
      if (isRollerReady && !hasCocBonusDice && !options?.fixedDice) {
        diceBoxResults = await globalRoll(notation, {
          skillName: fieldLabel,
          targetValue: result.targetValue,
          // Don't pass successLevel yet - we'll recalculate after getting the actual roll
          characterId,
          characterName,
        });

        // Override result with actual 3D dice values
        if (diceBoxResults && diceBoxResults.length > 0) {
          const normalized = normalizeDiceBoxRoll(diceBoxResults);
          if (result.pool) {
            const actual = gradePool(result.pool, normalized.rolls);
            if (!actual) throw new Error("Physical dice do not match the requested pool");
            Object.assign(result, actual);
          } else {
            result.rolled = normalized.total;
            result.rolls = normalized.rolls;
          }
          // The pre-computed tens/units dice belong to the discarded virtual roll and
          // would contradict the 3D total (chat card and roll desk both print them).
          // Bonus/penalty rolls never take this path, so there is one die of each.
          if (result.tensDice?.length) {
            const tens = tensOfRoll(result.rolled);
            const units = result.rolled % 10;
            result.tensDice = [tens];
            result.unitsDice = [units];
            result.selectedTens = tens;
            result.selectedUnits = units;
          }

          // Grade the actual dice and modifier after keep/drop, not the discarded virtual roll.
          if (totalOnlyGrade) result.successLevel = gradeTotal();
          if (optedInComparison) {
            refreshRollComparison(result);
          } else if (result.targetValue !== undefined) {
            // Check for DSL rules first
            if (rollRules) {
              const dslLevel = evaluateWithDSLRules(
                result.rolled,
                result.targetValue,
                result.resolvedDiceExpr ?? expression,
                rollRules,
                result.difficulty,
              );
              if (dslLevel) {
                result.successLevel = dslLevel.id as SuccessLevel;
              }
            }
            // Check for coc7 system prefix
            else if ((result.resolvedDiceExpr ?? expression).toLowerCase().startsWith("coc7:")) {
              const judged = judgePercentileCheck({
                rolled: result.rolled,
                value: result.targetValue,
                difficulty: result.difficulty,
              });
              if (judged) result.successLevel = judged.level as SuccessLevel;
            }
          }
        }
      } else if (!onDiceRoll) {
        // No 3D dice available - enhance result with DSL success level if needed
        if (rollRules && result.targetValue !== undefined && !optedInComparison) {
          const dslLevel = evaluateWithDSLRules(
            result.rolled,
            result.targetValue,
            result.resolvedDiceExpr ?? expression,
            rollRules,
            result.difficulty,
          );
          if (dslLevel) {
            result.successLevel = dslLevel.id as SuccessLevel;
          }
        }
      }

      const faceResult = options?.faceResult?.(result.rolls);
      let checkDisplay: SkillCheckRoll["checkDisplay"];
      if (options?.gradeCheck) {
        if (result.targetValue === undefined) throw new Error("A custom check requires a target");
        const { checkDisplay: display, ...grade } = options.gradeCheck(result.rolled, result.targetValue);
        checkDisplay = display;
        Object.assign(result, grade);
      }
      if (onDiceRoll && !(isRollerReady && !hasCocBonusDice && !options?.fixedDice)) {
        await onDiceRoll(notation, {
          skillName: fieldLabel,
          targetValue: result.targetValue,
          successLevel: extractSuccessLevelId(result.successLevel),
        });
      }

      // 擲後動作：成長勾只在擲骰當下判定一次（之後花幸運把失敗轉成成功不會補勾）
      const ruleId = resolveRollRuleId(result.pool ? result.expression : result.resolvedDiceExpr ?? expression, rollRules);
      const successLevelId = extractSuccessLevelId(result.successLevel);
      // Decided once, when the desk first shows the roll (it may tick the sheet), and never for a
      // push the database refuses as already posted.
      let improveDecided: { improve: RollImproveState | undefined } | null = null;
      const decideImprove = (): RollImproveState | undefined => {
        if (improveDecided) return improveDecided.improve;
        let improve: RollImproveState | undefined;
        const improveDecision = options?.improveTarget
          ? decideAutoImprove(findPostRollActions(rollRules, ruleId), {
              rollKey: options.rollKey,
              successLevel: successLevelId ?? "",
              bonusDice: result.bonusDice,
              pushed: isPush,
              visibility,
            })
          : "none";
        if (options?.improveTarget && successLevelId && improveDecision === "tick") {
          const target = options.improveTarget;
          if (!target.tryMark) target.mark();
          if (target.tryMark?.() !== false) {
            improve = {
              status: "ticked",
              undo: () => target.unmark(),
              isMounted: target.isMounted,
            };
          }
        } else if (successLevelId && improveDecision === "withheld-blind") {
          // 暗骰不勾：隊友看得到角色卡，勾了等於洩漏成功；結果卡改提示自行勾選
          improve = { status: "withheld-blind" };
        }
        improveDecided = { improve };
        return improve;
      };
      // 擲骰台：這筆結果（shown early or not, one entry: one time, one improve decision）
      let deskTimestamp: number | undefined;
      const deskEntry = (sent: boolean, chatMessageId: string | undefined): RollPanelEntry => ({
        ...buildRollPanelEntry({
          id: rollId,
          timestamp: (deskTimestamp ??= Date.now()),
          label: fieldLabel ?? t("check"),
          result,
          faceResult,
          checkDisplay,
          visibility,
          sentToChat: sent,
          messageId: chatMessageId,
          ruleId,
          rollKey: options?.rollKey,
          characterId: desk?.characterId ?? characterId,
          pushed: isPush,
          followsId: options?.pushOf,
          // 只有帶目標值的檢定能強推，才需要留重擲用的輸入
          replay:
            result.targetValue !== undefined
              ? { config, context, fieldLabel, argOverrides }
              : undefined,
          improve: decideImprove(),
        }),
        ...(options?.deskOutcome !== undefined && { total: options.deskOutcome, labelIsResult: true }),
        ...(successPool && poolTally && { successPool, total: poolTally.successes }),
        ...(unsent && { unsent }),
        ...(currentUserId && { rollerId: currentUserId }),
        delivery,
      });
      // A plain roll at the table is on the desk at once, marked as sending, and settles when its
      // chat row is stored. A push waits (the database may refuse it as already posted), and a
      // plugin's follow-up is shown by the follow-up itself.
      let shownEarly = false;
      const record = (entry: RollPanelEntry) => {
        const panel = useRollPanelStore.getState();
        if (desk?.onResult) {
          // A roll that finishes after leaving the screen must never take over another live desk.
          if (!mounted.current) return;
          panel.bindHostCharacter(desk.characterId);
          desk.onResult(desk.characterId);
        }
        panel.recordResult(entry, options?.initialFollowUpState);
      };

      // Send result to appropriate destination
      // For session: build payload directly using pre-computed result (avoid double roll)
      // For toast fallback: use RollService (single execution path)
      if (target === "session" && isInSession && currentUserId && currentUserName) {
        // Build chat payload directly using the already-computed result
        // This ensures 3D dice and chat show the same result
        const rootRoll = options?.followUpOf ?? rootIdOf(options?.consequenceOf, desk?.characterId ?? characterId);
        const basePayload = {
          id: rollId,
          timestamp: new Date(),
          rollerId: currentUserId,
          rollerName: currentUserName,
          characterId,
          characterName,
          ...(onBehalf && characterId ? { onBehalf: true as const } : {}),
          // A plugin's own delivery names the root to its RPC, and the server writes this
          ...(rootRoll && !options?.deliver && { followUpOf: rootRoll }),
          visibility,
        };

        let rollPayload: SkillCheckRoll | SimpleDiceRoll;

        if (result.successLevel && result.targetValue !== undefined) {
          // Skill check
          const successLevelId =
            typeof result.successLevel === "string"
              ? result.successLevel
              : result.successLevel.id;

          rollPayload = {
            ...basePayload,
            type: "skill_check" as const,
            skillName: fieldLabel ?? t("check"),
            targetValue: result.targetValue,
            roll: result.rolled,
            successLevel: successLevelId as SuccessLevel,
            ...(result.difficulty && { difficulty: result.difficulty }),
            bonusDice: result.bonusDice,
            unitsDice: result.unitsDice,
            tensDice: result.tensDice,
            selectedUnits: result.selectedUnits ?? result.rolled % 10,
            selectedTens: result.selectedTens ?? tensOfRoll(result.rolled),
            ...skillCheckFaces(result),
            ...(options?.rollKey && { rollKey: options.rollKey }),
            ...(checkDisplay && { checkDisplay }),
            ...(options?.gradeCheck && options.followUpOf && {
              followsRollId: options.followUpOf,
              ...(options.followUpLabel && { followUpLabel: options.followUpLabel }),
            }),
            ...(options?.pushOf && { pushed: true as const, followsRollId: options.pushOf }),
          };
        } else {
          // Simple roll
          // Opted-in expressions retain their keep/drop notation and actual modifier in chat.
          const chatNotation = result.pool || totalOnlyGrade ? notation : simpleRollNotation(
            resolvedExpression, result.rolls, result.rolled,
          );
          const comparison = comparisonExtras(result);
          const gradedLevel = result.pool ? undefined : totalOnlyGrade
            ? extractSuccessLevelId(result.successLevel)
            : gradesFromTotal(rollRules, resolvedExpression, chatNotation) && !graded?.allSurfaces
              ? gradeTotal()
              : undefined;

          rollPayload = successPool && poolTally
            ? {
                ...basePayload,
                type: "simple" as const,
                notation,
                rolls: result.rolls,
                total: poolTally.successes,
                ...(fieldLabel ? { label: fieldLabel } : {}),
                successPool,
                ...(options?.pushOf && { pushed: true as const, followsRollId: options.pushOf }),
              }
            : {
                ...basePayload,
                type: "simple" as const,
                notation: chatNotation,
                rolls: result.rolls,
                total: result.rolled,
                ...(fieldLabel ? { label: fieldLabel } : {}),
                ...(options?.skillKey && { skillKey: options.skillKey }),
                ...(fieldLabel && options?.labelIsResult && { labelIsResult: true }),
                ...(options?.tableDraw && { tableDraw: options.tableDraw, modifier: options.tableDraw.modifier, followsRollId: options.tableDraw.followsRollId }),
                ...(options?.chatNote ? { label: [fieldLabel, options.chatNote].filter(Boolean).join(copyListSeparator(locale)) }
                  : faceResult && { label: [fieldLabel, faceResult].filter(Boolean).join(copyListSeparator(locale)), labelIsResult: true }),
                ...comparison,
                ...(gradedLevel ? { successLevel: gradedLevel as SuccessLevel } : {}),
                ...poolRowFields(result),
              };
        }

        if (options?.deliver) {
          // The caller's delivery rejects for itself: never retried through the chat sink, and the
          // desk records nothing. Skipping the sink loses nothing: its only handler inserts the chat
          // row (use-session-chat-roll), and other clients' 3D dice (chat realtime INSERT) and
          // Discord (outbox trigger) follow the row whoever wrote it.
          const delivered = await options.deliver(rollPayload);
          if (typeof delivered?.messageId !== "string" || delivered.messageId === "") {
            throw new Error("A roll delivery must return the chat message id");
          }
          messageId = delivered.messageId;
          sentToChat = true;
        } else {
          if (!isPush && !options?.followUpOf) {
            record({ ...deskEntry(false, undefined), sending: true });
            shownEarly = true;
          }
          // Whatever happens below, a result shown early does not stay `sending`.
          const settleUnsent = () => {
            if (shownEarly) useRollPanelStore.getState().settleEntry(rollId, { sentToChat: false });
          };
          let dispatchResult: Awaited<ReturnType<typeof diceDispatchManager.dispatch>>;
          try {
            dispatchResult = await diceDispatchManager.dispatch(rollPayload);
          } catch (error) {
            settleUnsent();
            throw error;
          }
          if (dispatchResult.success) {
            sentToChat = true;
          } else if (rollPayload.followsRollId && isFollowUpAlreadyPosted(dispatchResult)) {
            // The child already exists. Do not fall back to a second send or record it on the desk.
            if (isPush) toast.error(t("pushAlreadyDone"));
            return { result: null, writes: [], followUpAlreadyPosted: true };
          } else {
            console.error("[Roll] Failed to dispatch dice roll:", dispatchResult.error);
            // 只有真的寫進聊天才算「已送到聊天」
            try {
              sentToChat = await sendDiceRoll(rollPayload);
            } catch (error) {
              settleUnsent();
              throw error;
            }
          }
          // Kept so the desk can send the same roll again (same id, same faces), never re-rolled
          if (!sentToChat && currentTableId) unsent = { roll: rollPayload, tableId: currentTableId };
          delivery = sentToChat ? "accepted" : "pending";
        }
      } else if (
        !isRollerReady &&
        !onDiceRoll &&
        useRollPanelStore.getState().docks.length === 0
      ) {
        // No 3D dice, not in session and no roll panel to show the result: toast the
        // pre-computed result. With a panel mounted the toast would be a second layer
        // for the same roll, covering the panel's push button.
        // This avoids double roll that would occur if using rollService.roll()
        const title = fieldLabel
          ? t("toast.title", { label: fieldLabel })
          : t("toast.defaultTitle");
        const toastRoll = toToastDiceRoll(
          result,
          fieldLabel,
          currentUserId,
          currentUserName,
          characterId,
          characterName,
          t("check"),
          visibility,
          totalOnlyGrade ? extractSuccessLevelId(result.successLevel) : undefined,
          checkDisplay,
        );

        toast(title, {
          description: faceResult ? `${faceResult} (${result.rolls.join(copyListSeparator(locale))})` : <DiceResultDisplay roll={toastRoll} />,
        });
      }

      const entry = deskEntry(sentToChat, messageId);
      // A plugin's follow-up is shown by the follow-up itself, under the entry it follows: the desk
      // keeps that entry as its latest result
      if (shownEarly) {
        useRollPanelStore.getState().settleEntry(rollId, {
          sentToChat, delivery, ...(messageId && { messageId }), ...(unsent && { unsent }),
        });
      } else if (!options?.followUpOf) record(entry);
      for (const listener of listenersRef.current) {
        listener({ entry, result, config, fieldLabel, visibility });
      }

      return { result, writes: macroEval.writes, entry };
    },
    [
      locale,
      globalRoll,
      isRollerReady,
      warmUpDice,
      onDiceRoll,
      isInSession,
      currentUserId,
      currentUserName,
      currentTableId,
      characterId,
      characterName,
      onBehalf,
      sendDiceRoll,
      t,
      rollRules,
      system,
      listenersRef,
      desk,
    ],
  );
}

/**
 * `executeRollWithDelivery`'s answer from one execute: `duplicate` when the table already had the
 * follow-up the roll named, `failed` when nothing was rolled, else the desk entry's delivery.
 */
export function toRollDeliveryOutcome(
  outcome: { result: RollExpressionResult | null; followUpAlreadyPosted?: true; entry?: RollPanelEntry } | null,
): RollDeliveryOutcome {
  if (outcome?.followUpAlreadyPosted) return { delivery: "duplicate", result: null };
  if (!outcome?.result || !outcome.entry) return { delivery: "failed", result: null };
  return { delivery: outcome.entry.delivery === "accepted" ? "accepted" : "pending", result: outcome.result, entry: outcome.entry };
}
