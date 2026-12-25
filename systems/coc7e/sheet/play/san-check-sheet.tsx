"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { Dialog } from "@skald/sheet-sdk/components/ui/dialog";
import { RollOptionsFrame } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-options-dialog";
import { AudienceOptions, LossPairInput, useRollAudience } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-option-groups";
import { nextMythosAward, parseSanLoss, SAN_LOSS_PRESETS } from "../../domain/play/san-loss";
import { useSanRollFor } from "./use-san-roll";
import type { CocPlayContextValue } from "./play-context";
import { useCocPlay } from "./play-context";

/**
 * The SAN check, from a tap on the SAN value in play: pick the loss (success/failure)
 * and whether the source is of the Mythos, then roll d100 against the current SAN through the
 * sheet's roll path with key `san`. The desk's result gets the SAN follow-up, which owns the loss:
 * this sheet only hands it the picked loss, and the follow-up rolls and applies it at once.
 */
export default function SanCheckSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { model, slug, values } = useCocPlay();
  return <SanCheckDialog open={open} onOpenChange={onOpenChange} model={model} slug={slug} values={values} />;
}

type SanSource = Pick<CocPlayContextValue, "model" | "slug" | "values">;

export function SanCheckDialog({ open, onOpenChange, model, slug, values }: SanSource & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    {open && <Content model={model} slug={slug} values={values} onClose={() => onOpenChange(false)} />}
  </Dialog>;
}

function Content({ onClose, model, slug, values }: SanSource & { onClose: () => void }) {
  const t = useTranslations("cocPlay.sanCheck");
  const audience = useRollAudience();
  const current = model.vitals.san.current;

  // No loss picked in advance: the Keeper names it, here or on the result card
  const [success, setSuccess] = useState("");
  const [failure, setFailure] = useState("");
  const [mythos, setMythos] = useState(false);

  const pair = parseSanLoss(`${success}/${failure}`);
  const pairText = `${success.trim().toUpperCase()}/${failure.trim().toUpperCase()}`;
  const blank = success.trim() === "" && failure.trim() === "";
  const label = blank
    ? t(mythos ? "labelNoLossMythos" : "labelNoLoss")
    : t(mythos ? "labelMythos" : "label", { pair: pairText });
  const rollSan = useSanRollFor(label, current, values);

  const roll = async () => {
    if (!pair && !blank) return;
    const pending = rollSan({ success: success.trim(), failure: failure.trim(), mythos }, false, audience.value);
    onClose();
    await pending;
  };

  return (
    <RollOptionsFrame
      title={
        <span className="flex items-baseline gap-3">
          <span>{t("title")}</span>
          <span className="font-normal tabular-nums text-muted-foreground">{t("current", { value: current })}</span>
        </span>
      }
      rollLabel={t("roll", { target: current })}
      onRoll={() => void roll()}
    >
      <div className="-mt-3 space-y-4" data-coc-san-check>
        <LossPairInput
          success={success} failure={failure} setSuccess={setSuccess} setFailure={setFailure}
          presets={SAN_LOSS_PRESETS} selectedPreset={pairText} valid={!!pair || blank}
          labels={{ loss: t("lossLabel"), success: t("success"), failure: t("failure"), invalid: t("invalid") }}
        />
        {blank && <p className="text-xs text-muted-foreground">{t("deferHint")}</p>}
        <label className="flex items-start gap-3">
          <Checkbox checked={mythos} onCheckedChange={(checked) => setMythos(checked === true)} className="mt-0.5 size-5" />
          <span className="space-y-0.5">
            <span className="block text-sm">{t("mythos")}</span>
            <span className="block text-xs text-muted-foreground">{t(`mythosHint.${slug}`, { award: nextMythosAward(model.mythosShocks) })}</span>
          </span>
        </label>
        <AudienceOptions marker="coc" {...audience} />
        <p className="text-xs text-muted-foreground">{t("rules")}</p>
      </div>
    </RollOptionsFrame>
  );
}
