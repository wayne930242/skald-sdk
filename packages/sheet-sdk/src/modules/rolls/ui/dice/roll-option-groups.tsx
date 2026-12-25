"use client";

import { useContext, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { IntegerTextInput } from "@skald/sheet-sdk/components/ui/integer-text-input";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { ROLL_AUDIENCES, type RollAudience } from "../../domain/roll-panel";
import { RollDeskScope, useRollPanelStore } from "../stores/roll-panel-store";
import { useRollSessionStore } from "../stores/roll-session-store";
import { SEGMENT_ITEM_CLASS } from "./roll-options-dialog";

interface OptionGroupProps {
  label: string;
  children: ReactNode;
  [attribute: `data-${string}`]: string | boolean;
}

export function OptionGroup({ label, children, ...attributes }: OptionGroupProps) {
  return (
    <div className="grid gap-2" {...attributes}>
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

interface ChoiceProps<Value extends string> {
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  label: string;
}

/** One choice of a roll as a segment (a threat type, a mode); exactly one option stays picked. */
export function ChoiceOptions<Value extends string>({ options, value, onChange, label }: ChoiceProps<Value>) {
  return (
    <OptionGroup label={label}>
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={(next) => {
          const picked = options.find((option) => option.value === next);
          if (picked) onChange(picked.value);
        }}
        aria-label={label}
        className="flex w-full flex-wrap gap-0 rounded-full border bg-muted p-1"
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label} className={SEGMENT_ITEM_CLASS}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </OptionGroup>
  );
}

interface ModifierProps {
  values: readonly number[];
  value: number;
  onChange: (value: number) => void;
  label: string;
}

export function ModifierOptions({ values, value, onChange, label }: ModifierProps) {
  const options = values.map((option) => ({
    value: String(option),
    label: option > 0 ? `+${option}` : option < 0 ? `−${-option}` : "0",
  }));
  return <ChoiceOptions options={options} value={String(value)} onChange={(next) => onChange(Number(next))} label={label} />;
}

interface AudienceChoice {
  value: RollAudience | undefined;
  onChange: (audience: RollAudience) => void;
}

/** Mount in the body of an open dialog: each opening gets its own copy of the table default. */
export function useRollAudience(): AudienceChoice {
  const inTable = useRollSessionStore((state) => !!state.currentUserId && !!state.currentTableId);
  const tableAudience = useRollPanelStore((state) => state.audience);
  const [audience, setAudience] = useState(useContext(RollDeskScope)?.audience ?? tableAudience);
  return { value: inTable ? audience : undefined, onChange: setAudience };
}

export function AudienceOptions({ marker, value, onChange }: AudienceChoice & { marker: string }) {
  const t = useTranslations("roll.panel.audience");
  if (value === undefined) return null;
  return (
    <OptionGroup label={t("label")} {...{ [`data-${marker}-roll-audience`]: true }}>
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={(next) => {
          const audience = ROLL_AUDIENCES.find((option) => option === next);
          if (audience !== undefined) onChange(audience);
        }}
        aria-label={t("group")}
        className="w-full gap-0 rounded-full border bg-muted p-1"
      >
        {ROLL_AUDIENCES.map((option) => (
          <ToggleGroupItem key={option} value={option} className={SEGMENT_ITEM_CLASS}>
            {t(option)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {value === "gm" && <p className="text-xs text-muted-foreground">{t("gmHint")}</p>}
    </OptionGroup>
  );
}

interface LossPairProps {
  success: string;
  failure: string;
  setSuccess: (value: string) => void;
  setFailure: (value: string) => void;
  presets: readonly `${string}/${string}`[];
  /** The current pair as normalized by the caller for comparison with its presets. */
  selectedPreset: string;
  valid: boolean;
  labels: { loss: string; success: string; failure: string; invalid?: string };
  compact?: boolean;
}

export function LossPairInput({
  success, failure, setSuccess, setFailure, presets, selectedPreset, valid, labels, compact,
}: LossPairProps) {
  const inputClass = compact
    ? "h-11 flex-1 text-center text-base tabular-nums md:h-9"
    : "h-12 flex-1 text-center text-lg tabular-nums";
  return (
    <div className="space-y-2">
      <span className="text-xs font-semibold text-muted-foreground">{labels.loss}</span>
      <div className="flex items-center gap-2">
        <IntegerTextInput min={0} value={success} onValueChange={setSuccess} aria-label={labels.success} aria-invalid={!valid} placeholder="0" className={inputClass} />
        <span aria-hidden className="text-muted-foreground">/</span>
        <IntegerTextInput min={0} value={failure} onValueChange={setFailure} aria-label={labels.failure} aria-invalid={!valid} placeholder="1D6" className={inputClass} />
      </div>
      {!valid && labels.invalid && <p className="text-xs text-destructive">{labels.invalid}</p>}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => {
          const selected = selectedPreset === preset;
          return (
            <Button
              key={preset} type="button" size="sm" variant={selected ? "default" : "outline"} aria-pressed={selected}
              onClick={() => {
                const [successLoss, failureLoss] = preset.split("/");
                setSuccess(successLoss);
                setFailure(failureLoss);
              }}
              className={compact ? "min-h-11 rounded-full tabular-nums md:min-h-8" : "min-h-11 rounded-full tabular-nums md:min-h-9"}
            >
              {preset}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
