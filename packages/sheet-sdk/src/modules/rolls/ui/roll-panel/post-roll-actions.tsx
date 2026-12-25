"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { LoadedSystem } from "@skald/types/system";
import {
  evaluatePostRollActions,
  findPostRollActions,
  type SpendOption,
  type SpendPostRollAction,
} from "@skald/dice";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { entryPostRollState, readResourceValue } from "@skald/sheet-sdk/modules/rolls/domain/post-roll";
import type { RollPanelEntry } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";
import { RollFollowUpSlot, useRollFollowUps } from "./roll-follow-ups";

/** 擲骰台寫入角色卡的通道：與角色卡自己的欄位走同一條寫入路徑（runtime.setField → Yjs） */
export interface RollPanelSheet {
  data: Record<string, unknown>;
  /** 只有擁有者自己可編輯的角色卡能寫；GM 看別人的卡、唯讀卡都不能 */
  writable: boolean;
  commitData?: import("@skald/sheet-sdk/modules/systems/ui/character-commit").CommitSheetData;
  setField: (path: string, value: unknown) => void;
  /**
   * Computes a write from the sheet's latest data (other tabs' merged changes included, even before
   * they render) and writes the top-level keys `update` returns; `null` writes nothing. True when
   * something was written. Absent on a host without it: use `setField`.
   */
  updateData?: (update: (data: Record<string, unknown>) => Record<string, unknown> | null) => boolean;
  save: () => Promise<void>;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

interface PostRollActionsProps {
  entry: RollPanelEntry;
  system: LoadedSystem;
  sheet?: RollPanelSheet;
  /** 擲骰台現在服務的角色卡；擲的是別張卡的結果不開動作（沒帶就不比對） */
  hostCharacterId?: string | null;
}

/**
 * 擲骰台上一筆結果可以做的事：強推與花幸運，再加上外掛為這張角色卡元件註冊的後續
 * （`rollFollowUps`：CoC 的 SAN 損失、傷害）。
 * 哪些能做由系統宣告的規則（`postRollActions`）和這一擲、角色卡現況決定
 * （`evaluatePostRollActions`），這裡只負責顯示與觸發。系統沒有宣告、也沒有後續時什麼都不畫。
 */
export function PostRollActions({ entry, system, sheet, hostCharacterId }: PostRollActionsProps) {
  const foreign =
    hostCharacterId !== undefined && !!entry.characterId && entry.characterId !== hostCharacterId;
  const followUps = useRollFollowUps(system.config, !foreign);
  const followUp = foreign ? null : (
    <RollFollowUpSlot
      entry={entry}
      system={system}
      followUps={followUps}
      sheet={sheet}
      hostCharacterId={hostCharacterId}
    />
  );
  const actions = <RuleActions entry={entry} system={system} sheet={sheet} foreign={foreign} />;
  return (
    <>
      {actions}
      {followUp}
    </>
  );
}

/** The push and Luck actions the System's rules declare; nothing when none applies. */
function RuleActions({
  entry,
  system,
  sheet,
  foreign,
}: Omit<PostRollActionsProps, "hostCharacterId"> & { foreign: boolean }) {
  const t = useTranslations("roll.panel.actions");
  const tDice = useTranslations("dice");
  const roll = useRollOptional();
  const [busy, setBusy] = useState(false);

  const actions = findPostRollActions(system.dsl?.rollRules, entry.ruleId);
  const spendRule = actions.find(
    (action): action is SpendPostRollAction => action.kind === "spend",
  );
  const stored = spendRule && sheet ? readResourceValue(sheet.data, spendRule) : undefined;
  const evaluation = evaluatePostRollActions(
    actions,
    entryPostRollState(
      entry,
      sheet && spendRule ? { value: stored ?? 0, writable: sheet.writable } : undefined,
    ),
  );

  if (!roll || foreign || (!evaluation.push && !evaluation.spend)) return null;

  const { push, spend } = evaluation;
  const showLuck =
    !!spend &&
    spend.options.length > 0 &&
    !entry.luckAlreadyPosted &&
    (spend.available || spend.reason === "too-low" || spend.reason === "not-writable");
  const finalPush = !!push && entry.pushed === true;
  if (!push?.available && !showLuck && !finalPush) return null;

  const levelName = (level: string) => tDice(`successLevel.${level}`);

  const pushNow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await roll.pushRoll(entry.id);
    } finally {
      setBusy(false);
    }
  };

  const spendLuck = async (option: SpendOption) => {
    if (busy || !sheet || !spendRule || stored === undefined) return;
    setBusy(true);
    const { resource } = spendRule;
    let deducted = false;
    let alreadyPosted = false;
    try {
      // 先扣（走角色卡的寫入路徑），再送訊息；任何一步失敗都把點數還回去。
      // 用函式更新：以寫入當下的值加減，不被畫面上較舊的值蓋掉中間的其他變動
      sheet.setField(resource, (prev: unknown) => (finiteOr(prev, stored)) - option.cost);
      deducted = true;
      await sheet.save();
      const announced = await roll.announceLuckSpend(entry.id, option);
      alreadyPosted = announced === "already-posted";
      if (announced !== true) throw new Error("luck announcement was not sent");
    } catch {
      try {
        if (deducted) {
          sheet.setField(resource, (prev: unknown) => finiteOr(prev, stored - option.cost) + option.cost);
          await sheet.save();
        }
      } catch {
        // 還原本身也失敗：下面的提示仍要出現，讓玩家去核對幸運值
      }
      // 已經接續過：roll-context 說明過了，這裡只還回點數
      if (!alreadyPosted) toast.error(t("luck.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3" data-post-roll-actions>
      {push?.available && (
        <div className="space-y-1">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void pushNow()}
            aria-describedby={`push-hint-${entry.id}`}
            className="min-h-11 w-full md:min-h-9"
          >
            {t("push")}
          </Button>
          <p id={`push-hint-${entry.id}`} className="text-xs text-muted-foreground">
            {t("pushHint")}
          </p>
        </div>
      )}

      {finalPush && (
        <p className="text-xs text-muted-foreground" data-push-final>
          {t("pushedFinal")}
        </p>
      )}

      {showLuck && spend && (
        <div role="group" aria-label={t("luck.title")} className="space-y-1.5" data-luck-spend>
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-semibold">{t("luck.title")}</h4>
            {sheet && spend.reason !== "not-writable" && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {t("luck.have", { value: stored ?? 0 })}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {spend.options.map((option) => (
              <Button
                key={option.level}
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || !spend.available || !option.affordable}
                onClick={() => void spendLuck(option)}
                aria-label={t("luck.option", {
                  cost: option.cost,
                  level: levelName(option.level),
                })}
                className="min-h-11 flex-1 tabular-nums md:min-h-9"
              >
                {t("luck.optionLabel", { level: levelName(option.level), cost: option.cost })}
              </Button>
            ))}
          </div>
          {spend.reason === "too-low" && spend.cheapest && (
            <p className="text-xs text-muted-foreground" role="status">
              {t("luck.tooLow", {
                level: levelName(spend.cheapest.level),
                cost: spend.cheapest.cost,
                value: stored ?? 0,
              })}
            </p>
          )}
          {spend.reason === "not-writable" && (
            <p className="text-xs text-muted-foreground" role="status">
              {t("luck.notWritable")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
