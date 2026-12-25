"use client";

import { use, useEffect, useMemo, useState } from "react";
import { Pencil, Star } from "lucide-react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import type { DeclaredDifficulty } from "@skald/dice";
import { Dialog } from "@skald/sheet-sdk/components/ui/dialog";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { cn } from "@skald/sheet-sdk/lib/utils";
import {
  BonusDiceOptions,
  DifficultyOptions,
  RollOptionsFrame,
} from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-options-dialog";
import type { CustomRollOptionsProps } from "@skald/sheet-sdk/modules/rolls/ui/dice/use-roll-gesture";
import { thresholdsFor } from "@skald/sheet-sdk/modules/rolls";
import { AudienceOptions, useRollAudience } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-option-groups";
import { loadCocRollMessages } from "./messages";
import { useCocRollActions, type CocRollActions } from "./roll-actions";

/** The one-time hint after the first roll, from the dialog's labels (loading them for the dialog too). */
export function loadHint(locale: string): Promise<string> {
  loadCocRollMessages.retry(locale);
  return loadCocRollMessages(locale).then((labels) => String(labels.hint));
}

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/**
 * One CoC roll's options, opened by the sheet roll gesture (a long-press, a right-click
 * or Shift+Enter; a tap rolls at once): the declared difficulty, bonus or penalty dice and, in a
 * table, who sees this roll (送到). Every opening starts from Regular, no bonus dice, and the table's
 * audience; nothing carries over to the next roll. `data` holds `targetValue`, `showBonusDice`,
 * `showDifficulty`, `minDice` and `maxDice`.
 */
export default function CocRollOptions({ open, onOpenChange, ...rest }: CustomRollOptionsProps) {
  const locale = useLocale();
  const messages = useMessages();
  const own = use(loadCocRollMessages(locale));
  const merged = useMemo(() => ({ ...messages, cocRoll: own }), [messages, own]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      <Dialog open={open} onOpenChange={onOpenChange}>
        {open && <Content {...rest} onClose={() => onOpenChange(false)} />}
      </Dialog>
    </NextIntlClientProvider>
  );
}

/**
 * ☆ and ✎ of the row that opened the dialog: the pin stays in the dialog; the edit
 * closes it and opens the value's editor.
 */
function RowActions({ name, actions, onClose }: { name: string; actions: CocRollActions; onClose: () => void }) {
  const t = useTranslations("cocRoll");
  const { pin, edit, prepareEdit } = actions;
  useEffect(() => {
    if (edit) prepareEdit?.();
  }, [edit, prepareEdit]);
  return (
    <div className="flex shrink-0 items-center gap-1" data-coc-roll-row-actions>
      {pin && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-pressed={pin.pinned}
          aria-label={pin.pinned ? t("unpin", { name }) : t("pin", { name })}
          onClick={pin.toggle}
        >
          <Star className={cn("size-5", pin.pinned && "fill-accent text-accent")} aria-hidden="true" />
        </Button>
      )}
      {edit && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={t("edit", { name })}
          onClick={() => {
            onClose();
            edit();
          }}
        >
          <Pencil className="size-5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

function Content({ name, data, onRoll, onClose }: Omit<CustomRollOptionsProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const t = useTranslations("cocRoll");
  const actions = useCocRollActions();
  const hasActions = !!actions && (!!actions.pin || !!actions.edit);
  const audience = useRollAudience();
  const targetValue = finite(data?.targetValue);
  const showBonusDice = data?.showBonusDice === true;
  const showDifficulty = data?.showDifficulty === true;
  const range = { min: finite(data?.minDice) ?? -2, max: finite(data?.maxDice) ?? 2 };

  const [bonusDice, setBonusDice] = useState(0);
  const [difficulty, setDifficulty] = useState<DeclaredDifficulty>("regular");

  const thresholds = targetValue === undefined ? null : thresholdsFor(targetValue);
  const target = thresholds ? thresholds[showDifficulty ? difficulty : "regular"] : undefined;
  const count = Math.abs(bonusDice);
  const rollLabel =
    target === undefined
      ? undefined
      : bonusDice > 0
        ? t("rollTargetBonus", { target, count })
        : bonusDice < 0
          ? t("rollTargetPenalty", { target, count })
          : t("rollTarget", { target });

  const roll = () =>
    onRoll({
      bonusDice: showBonusDice ? bonusDice : 0,
      difficulty: showDifficulty ? difficulty : "regular",
      ...(audience.value !== undefined && { visibility: audience.value }),
    });

  return (
    <RollOptionsFrame
      title={
        <span className="flex items-baseline gap-3">
          <span>{name}</span>
          {targetValue !== undefined && (
            <span className="tabular-nums font-normal text-muted-foreground">{targetValue}</span>
          )}
        </span>
      }
      rollLabel={rollLabel}
      onRoll={roll}
    >
      <div className="-mt-3 space-y-4" data-coc-roll-options>
        {(thresholds || hasActions) && (
          <div className={cn("flex items-center justify-between gap-2", hasActions && "-my-2")}>
            {thresholds ? (
              <p className="text-sm tabular-nums text-muted-foreground">
                {t("thresholds", { ...thresholds })}
              </p>
            ) : <span />}
            {hasActions && actions && <RowActions name={name} actions={actions} onClose={onClose} />}
          </div>
        )}
        {showDifficulty && (
          <DifficultyOptions value={difficulty} onChange={setDifficulty} thresholds={thresholds} />
        )}
        {showBonusDice && <BonusDiceOptions range={range} value={bonusDice} onChange={setBonusDice} />}
        <AudienceOptions marker="coc" {...audience} />
        <div className="space-y-1 text-xs text-muted-foreground">
          {(showBonusDice || showDifficulty) && <p>{t("oneRoll")}</p>}
          {audience.value === undefined && <p>{t("practice")}</p>}
        </div>
      </div>
    </RollOptionsFrame>
  );
}
