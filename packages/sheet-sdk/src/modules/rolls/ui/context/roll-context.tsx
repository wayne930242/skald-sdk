"use client";

import * as React from "react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import type { RollConfig, RollExpressionResult } from "@skald/dice/roll-expression";
import { useRollSessionStore } from "../stores/roll-session-store";
import { useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { registerRollAdjuster } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-adjusters";
import { buildLuckSpendRoll, entryPostRollState } from "@skald/sheet-sdk/modules/rolls/domain/post-roll";
import {
  ADJUSTMENTS_KEY,
  buildRollAdjustment,
  effectiveStanding,
  mayAdjustRoll,
  rollAdjustments,
  rollStanding,
  sameAdjustment,
  withStoredAdjustment,
  withUnsentAdjustment,
  type RollAdjustmentChange,
  type RollAdjustmentOutcome,
  type RollAdjustments,
} from "@skald/sheet-sdk/modules/rolls/domain/adjust-roll";
import type { RollPanelEntry } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";
import { isFollowUpAlreadyPosted } from "@skald/sheet-sdk/modules/rolls/domain/roll-follow-ups";
import { useDiceRollerStore, selectIsRollerReady } from "@skald/sheet-sdk/modules/rolls/ui/stores/dice-roller-store";
import { useSystemOptional } from "@skald/sheet-sdk/components/providers/system-provider";
import { evaluatePostRollActions, findPostRollActions, type SpendOption } from "@skald/dice";
import { nanoid } from "nanoid";
import { diceDispatchManager } from "@skald/sheet-sdk/modules/rolls/ui/roll-sink";
import { toRollDeliveryOutcome, useExecuteRoll } from "./use-execute-roll";
import type {
  DiceRollerCallback,
  ExecuteRollOptions,
  RollContextValue,
  RollDeliveryOutcome,
  RollFollowUpRequest,
  RollFollowUpOutcome,
  RollResultListener,
} from "../../domain/roll-context-types";

const RollContext = React.createContext<RollContextValue | null>(null);

export { simpleRollNotation, evaluateWithDSLRules } from "../../domain/roll-result-format";
export type {
  DiceRollerCallback,
  ExecuteRollOptions,
  FixedDie,
  RollContextValue,
  RollDelivered,
  RollDelivery,
  RollDeliveryOutcome,
  RollFollowUpRequest,
  RollFollowUpRolled,
  RollImproveTarget,
  RollResultEvent,
  RollResultListener,
} from "../../domain/roll-context-types";

interface RollProviderProps {
  children: React.ReactNode;
  characterId?: string;
  characterName?: string;
  /**
   * 桌主（GM）從隊友的角色卡擲骰：訊息以 GM 自己的名義送出、記下那張卡的角色
   * （資料庫 130 只讓桌主這樣做），聊天會顯示「GM（角色）」
   */
  onBehalf?: boolean;
  /** @deprecated 使用 global dice roller store 代替 */
  onDiceRoll?: DiceRollerCallback;
}

export function RollProvider({
  children,
  characterId,
  characterName,
  onBehalf,
  onDiceRoll,
}: RollProviderProps) {
  const { sendDiceRoll, currentUserId, currentUserName, currentTableId } =
    useRollSessionStore();
  const t = useTranslations("roll");
  const locale = useLocale();
  // We're in session if the session has user info and table ID set
  // Note: We don't require isConnected because that's for realtime subscription,
  // but we can still send messages to DB without the channel being ready
  const isInSession = !!currentUserId && !!currentTableId;

  // Global dice roller store
  const globalRoll = useDiceRollerStore((state) => state.roll);
  const isRollerReady = useDiceRollerStore(selectIsRollerReady);
  const warmUpDice = useDiceRollerStore((state) => state.warmUp);

  // Get system DSL rules if available
  const system = useSystemOptional();
  const rollRules = system?.dsl?.rollRules;

  const listenersRef = React.useRef(new Set<RollResultListener>());
  const onRollResult = React.useCallback((listener: RollResultListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const executeRollInternal = useExecuteRoll({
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
  });

  const executeRoll = React.useCallback(
    async (
      config: RollConfig,
      context: Record<string, number>,
      fieldLabel?: string,
      argOverrides?: Record<string, number>,
      options?: ExecuteRollOptions,
    ): Promise<RollExpressionResult | null> => {
      const outcome = await executeRollInternal(
        config,
        context,
        fieldLabel,
        argOverrides,
        options,
      );
      if (outcome?.entry) options?.onRecorded?.(outcome.entry.id);
      return outcome?.result ?? null;
    },
    [executeRollInternal],
  );

  // The same roll with what happened to it on its way (desk entry, unsent, follow-up already posted)
  const executeRollWithDelivery = React.useCallback(
    async (
      config: RollConfig,
      context: Record<string, number>,
      fieldLabel?: string,
      argOverrides?: Record<string, number>,
      options?: ExecuteRollOptions,
    ): Promise<RollDeliveryOutcome> => {
      return toRollDeliveryOutcome(await executeRollInternal(config, context, fieldLabel, argOverrides, options));
    },
    [executeRollInternal],
  );

  const executeMacroTrigger = React.useCallback(
    (
      config: RollConfig,
      context: Record<string, number>,
      fieldLabel?: string,
      argOverrides?: Record<string, number>,
      options?: ExecuteRollOptions,
    ) => executeRollInternal(config, context, fieldLabel, argOverrides, options),
    [executeRollInternal],
  );

  const pushRoll = React.useCallback(
    async (entryId: string): Promise<boolean> => {
      const panel = useRollPanelStore.getState();
      const entry = panel.results.find((item) => item.id === entryId);
      if (!entry?.replay) return false;
      const decision = evaluatePostRollActions(
        findPostRollActions(rollRules, entry.ruleId),
        entryPostRollState(entry, undefined),
      ).push;
      if (!decision?.available) return false;

      // 在第一個 await（3D 動畫、送出）之前就標記：動畫期間連點不會推第二次
      panel.patchEntry(entryId, { wasPushed: true });
      const { config, context, fieldLabel, argOverrides } = entry.replay;
      let outcome: Awaited<ReturnType<typeof executeRollInternal>> = null;
      try {
        outcome = await executeRollInternal(config, context, fieldLabel, argOverrides, {
          visibility: entry.visibility,
          rollKey: entry.rollKey,
          pushOf: entry.id,
          // 強推重擲同一個檢定：同樣的難度
          difficulty: entry.difficulty,
        });
      } finally {
        // 資料庫說已經推過了：按鈕要維持消失，不能還原成可以再按
        if (!outcome?.result && !outcome?.followUpAlreadyPosted) {
          useRollPanelStore.getState().patchEntry(entryId, { wasPushed: false });
        }
      }
      return !!outcome?.result;
    },
    [executeRollInternal, rollRules],
  );

  const announceLuckSpend = React.useCallback(
    async (entryId: string, option: SpendOption): Promise<boolean | "already-posted"> => {
      const panel = useRollPanelStore.getState();
      const entry = panel.results.find((item) => item.id === entryId);
      if (!entry) return false;
      // 只認規則現在還會開出來的那個選項：連點或過期的按鈕不會花第二次
      const offered = evaluatePostRollActions(
        findPostRollActions(rollRules, entry.ruleId),
        entryPostRollState(entry, { value: Number.POSITIVE_INFINITY, writable: true }),
      ).spend?.options.some(
        (candidate) => candidate.level === option.level && candidate.cost === option.cost,
      );
      if (!offered) return false;

      if (isInSession && currentUserId && currentUserName) {
        const payload = buildLuckSpendRoll({
          id: nanoid(),
          timestamp: new Date(),
          original: entry,
          option,
          who: {
            rollerId: currentUserId,
            rollerName: currentUserName,
            characterId,
            characterName,
          },
        });
        const dispatched = await diceDispatchManager.dispatch(payload);
        if (!dispatched.success) {
          if (isFollowUpAlreadyPosted(dispatched)) {
            // 別的分頁已經接續過了：再送一樣會被擋，也不能再扣幸運，按鈕收起來
            toast.error(t("luckAlreadyDone"));
            panel.patchEntry(entryId, { luckAlreadyPosted: true });
            return "already-posted";
          }
          if (!(await sendDiceRoll(payload))) return false;
        }
      }
      useRollPanelStore.getState().applyLuckSpend(entryId, option);
      return true;
    },
    [
      rollRules,
      isInSession,
      currentUserId,
      currentUserName,
      characterId,
      characterName,
      sendDiceRoll,
      t,
    ],
  );

  const adjustmentMessage = React.useCallback(
    (entry: RollPanelEntry, change: RollAdjustmentChange, messageId?: string) => {
      const record = rollAdjustments(useRollPanelStore.getState().followUps[entry.id]);
      return buildRollAdjustment({
        // A UUID: the chat keeps the message under it, also for a page that was loaded again. One whose
        // message was taken back is not used a second time.
        id: messageId && !record?.dropped?.includes(messageId) ? messageId : crypto.randomUUID(),
        timestamp: new Date(),
        original: entry,
        change,
        rules: rollRules,
        ...(record && { before: effectiveStanding(record) }),
        who: {
          rollerId: currentUserId ?? "local",
          rollerName: currentUserName ?? "Local",
          characterId,
          characterName,
          ...(onBehalf && characterId ? { onBehalf: true as const } : {}),
        },
      });
    },
    [rollRules, currentUserId, currentUserName, characterId, characterName, onBehalf],
  );

  const announceAdjustment = React.useCallback(
    async (entryId: string, change: RollAdjustmentChange, messageId?: string): Promise<RollAdjustmentOutcome> => {
      const panel = useRollPanelStore.getState();
      const entry = panel.results.find((item) => item.id === entryId);
      if (!entry || !mayAdjustRoll(entry, currentUserId, isInSession)) return "unavailable";
      const record: RollAdjustments = rollAdjustments(panel.followUps[entryId]) ?? {
        original: rollStanding(entry, rollRules),
        applied: [],
      };
      let { pending } = record;
      if (pending && (pending.sending || !sameAdjustment(pending.change, change))) return "busy";
      if (!pending) {
        pending = { change, roll: adjustmentMessage(entry, change, messageId), sending: true };
      }
      const { roll } = pending;
      // Claimed before the first await: a second press meanwhile finds it `sending`
      const claimed: RollAdjustments = { ...record, pending: { ...pending, sending: true } };
      panel.updateFollowUp(entryId, (state) => ({ ...state, [ADJUSTMENTS_KEY]: claimed }));
      let posted = false;
      try {
        // A roll nobody saw in chat (away from a table) changes on the desk alone
        posted =
          !entry.sentToChat ||
          (await diceDispatchManager.dispatch(roll)).success ||
          (useRollSessionStore.getState().currentTableId === currentTableId && (await sendDiceRoll(roll)));
      } finally {
        // From the latest record: the chat's echo may have settled this change already
        useRollPanelStore
          .getState()
          .updateAdjustments(entryId, (latest) => (posted ? withStoredAdjustment(latest, roll) : withUnsentAdjustment(latest, roll.id)));
      }
      const settled = rollAdjustments(useRollPanelStore.getState().followUps[entryId]);
      return posted || settled?.applied.some((step) => step.id === roll.id) ? "applied" : "unsent";
    },
    [rollRules, isInSession, currentUserId, currentTableId, sendDiceRoll, adjustmentMessage],
  );

  // The chat is no descendant of the sheet: what it changes on the desk goes through this sheet's sender
  React.useEffect(
    () => registerRollAdjuster({ characterId, adjust: announceAdjustment, message: adjustmentMessage }),
    [characterId, announceAdjustment, adjustmentMessage],
  );

  const rollFollowUp = React.useCallback(
    async (entryId: string, request: RollFollowUpRequest): Promise<RollFollowUpOutcome | null> => {
      const root = useRollPanelStore.getState().results.find((item) => item.id === entryId);
      if (!root) return null;
      const outcome = await executeRollInternal(
        { expression: request.expression, target: "session" },
        request.context ?? {},
        request.label,
        undefined,
        // 後續擲骰一律沿用原本那一擲的對象（暗骰的後續仍只有擲骰者與 GM 看得到）
        {
          visibility: root.visibility,
          followUpOf: root.id,
          faceResult: request.faceResult,
          chatNote: request.chatNote,
          fixedDice: request.fixedDice,
          gradeCheck: request.gradeCheck,
          followUpLabel: request.followUpLabel,
          ...(request.deliver && { deliver: request.deliver }),
        },
      );
      if (outcome?.followUpAlreadyPosted) return { followUpAlreadyPosted: true };
      const entry = outcome?.entry;
      if (!outcome?.result || !entry) return null;
      const faces = entry.tensDice?.length
        ? [entry.selectedTens ?? 0, entry.selectedUnits ?? 0]
        : [...entry.rolls];
      return {
        id: entry.id,
        total: entry.total,
        faces,
        ...(entry.successLevel !== undefined && { successLevel: entry.successLevel }),
        ...(entry.targetValue !== undefined && { targetValue: entry.targetValue }),
        sentToChat: entry.sentToChat,
        ...(entry.messageId !== undefined && { messageId: entry.messageId }),
      };
    },
    [executeRollInternal],
  );

  const postFollowUpNote = React.useCallback(
    async (entryId: string, note: { label: string; value: number }): Promise<boolean> => {
      const root = useRollPanelStore.getState().results.find((item) => item.id === entryId);
      // 原本那一擲沒送到聊天（桌外、送出失敗）時，記錄它的後果的那一行也不送：沒人看過那一擲
      if (!root || !root.sentToChat || !isInSession || !currentUserId || !currentUserName) return false;
      const payload = {
        id: nanoid(),
        timestamp: new Date(),
        rollerId: currentUserId,
        rollerName: currentUserName,
        characterId,
        characterName,
        ...(onBehalf && characterId ? { onBehalf: true as const } : {}),
        followUpOf: root.id,
        visibility: root.visibility,
        type: "simple" as const,
        notation: "",
        rolls: [],
        total: note.value,
        label: note.label,
      };
      const dispatched = await diceDispatchManager.dispatch(payload);
      return dispatched.success || (await sendDiceRoll(payload));
    },
    [isInSession, currentUserId, currentUserName, characterId, characterName, onBehalf, sendDiceRoll],
  );

  const value = React.useMemo<RollContextValue>(
    () => ({
      executeRoll,
      executeRollWithDelivery,
      executeMacroTrigger,
      pushRoll,
      announceLuckSpend,
      announceAdjustment,
      rollFollowUp,
      postFollowUpNote,
      onRollResult,
      isInSession,
      characterId,
      characterName,
      onBehalf: !!onBehalf,
    }),
    [
      executeRoll,
      executeRollWithDelivery,
      executeMacroTrigger,
      pushRoll,
      announceLuckSpend,
      announceAdjustment,
      rollFollowUp,
      postFollowUpNote,
      onRollResult,
      isInSession,
      characterId,
      characterName,
      onBehalf,
    ],
  );

  return <RollContext.Provider value={value}>{children}</RollContext.Provider>;
}

export function useRoll(): RollContextValue {
  const context = React.useContext(RollContext);
  if (!context) {
    throw new Error("useRoll must be used within a RollProvider");
  }
  return context;
}

export function useRollOptional(): RollContextValue | null {
  return React.useContext(RollContext);
}
