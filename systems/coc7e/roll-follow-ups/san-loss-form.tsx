"use client";

import { useTranslations } from "next-intl";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { LossPairInput } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-option-groups";
import type { Coc7eFamilySlug } from "@skald/types/system";
import { SAN_LOSS_PRESETS } from "../domain/play/san-loss";

interface LossFormProps {
  award: number;
  slug: Coc7eFamilySlug; success: string; failure: string; mythos: boolean;
  /** False only for a loss that does not parse; a blank loss (none picked yet) is not invalid */
  valid: boolean;
  backfill?: { text: string; change: (value: string) => void; deduct: boolean; setDeduct: (value: boolean) => void };
  setSuccess: (value: string) => void; setFailure: (value: string) => void; setMythos: (value: boolean) => void;
}

/** An ordinary SAN check can choose its loss. A check whose loss the rules set never mounts this form. */
export function SanLossForm({ award, slug, success, failure, mythos, valid, backfill, setSuccess, setFailure, setMythos }: LossFormProps) {
  const t = useTranslations("cocFollowUp.san");
  return <>
    {backfill ? (
      <div className="space-y-3"><label className="block space-y-1 text-sm">
        <span>{t("amountLabel")}</span>
        <Input type="number" inputMode="numeric" min={0} step={1} value={backfill.text}
          onChange={(event) => backfill.change(event.target.value)} />
      </label>
        <label className="flex items-center gap-3 text-sm">
          <Checkbox checked={backfill.deduct} onCheckedChange={(checked) => backfill.setDeduct(checked === true)} />
          {t("deduct")}
        </label>
      </div>
    ) : <LossPairInput
      compact success={success} failure={failure} setSuccess={setSuccess} setFailure={setFailure}
      presets={SAN_LOSS_PRESETS} selectedPreset={`${success}/${failure}`.toUpperCase()} valid={valid}
      labels={{ loss: t("lossLabel"), success: t("success"), failure: t("failure") }}
    />}
    <label className="flex items-start gap-3">
      <Checkbox checked={mythos} onCheckedChange={(checked) => setMythos(checked === true)} className="mt-0.5 size-5" />
      <span className="space-y-0.5"><span className="block text-sm">{t("mythos")}</span>
        <span className="block text-xs text-muted-foreground">{t(`mythosHint.${slug}`, { award })}</span></span>
    </label>
  </>;
}
