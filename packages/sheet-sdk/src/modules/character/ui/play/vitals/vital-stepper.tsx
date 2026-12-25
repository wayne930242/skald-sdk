"use client";

import { useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { ValueFace } from "./value-face";

interface VitalStepperProps {
  marker: string;
  id: string;
  name: string;
  current: number;
  /** The displayed maximum. `top` is the upper bound for writes, independently of this label. */
  max?: number;
  top: number;
  layout: "wide" | "card";
  overridden?: boolean;
  onChange?: (next: number) => void;
  normalize?: (value: number) => number;
  readOnlySteps?: "disabled";
  number?: (defaultNumber: ReactNode) => ReactNode;
  tone?: "flash" | "danger";
  caption?: string;
  [attr: `data-${string}`]: string | number | boolean | undefined;
}

const STEP = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-background/40 transition-colors hover:bg-muted disabled:opacity-40 disabled:hover:bg-background/40";

function VitalNumber({ marker, id, name, current, max, top, layout, overridden, onChange }: VitalStepperProps) {
  const t = useTranslations("sheetPlay.vitals");
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== "" && Number.isFinite(Number(draft))) onChange?.(Number(draft));
    setDraft(null);
  };
  if (draft !== null && onChange) {
    return (
      <input
        type="number"
        inputMode="numeric"
        autoFocus
        aria-label={t("edit", { name })}
        className="h-11 w-20 rounded-md border border-border bg-background text-center text-2xl font-semibold tabular-nums"
        value={draft}
        min={0}
        max={Number.isFinite(top) ? top : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") setDraft(null);
        }}
      />
    );
  }
  const shown = <ValueFace marker={marker} current={current} max={max} large={layout === "card"} overridden={overridden} title={t("overridden")} />;
  const label = max === undefined ? t("valueNoMax", { name, current }) : t("value", { name, current, max });
  const hook = { [`data-${marker}-vital-value`]: id };
  return onChange ? (
    <button type="button" className="flex min-h-11 min-w-16 items-center justify-center rounded-md px-1 hover:bg-muted/60"
      aria-label={`${label}${t("dot")}${t("edit", { name })}`} onClick={() => setDraft(String(current))} {...hook}>
      {shown}
    </button>
  ) : (
    <p className="flex min-h-11 min-w-16 items-center justify-center" aria-label={label} {...hook}>{shown}</p>
  );
}

export function VitalStepper({ marker, id, name, current, max, top, layout, overridden, onChange, normalize, readOnlySteps, number, tone, caption, ...data }: VitalStepperProps) {
  const t = useTranslations("sheetPlay.vitals");
  function write(value: number) {
    const next = normalize ? normalize(value) : Math.min(top, Math.max(0, Math.round(value)));
    if (next !== current) onChange?.(next);
  }
  const defaultNumber = <VitalNumber {...{ marker, id, name, current, max, top, layout, overridden }} onChange={onChange && write} />;
  const steps = !!onChange || readOnlySteps === "disabled";
  return (
    <div className={cn(
      "@container/vital flex min-w-0 items-center gap-1",
      layout === "card" ? "flex-col rounded-xl border border-transparent bg-muted/50 px-2 py-2" : "flex-col items-start",
      tone === "flash" && layout === "card" && "border-accent",
      tone === "danger" && layout === "card" && "border-red-500/70",
    )} {...{ [`data-${marker}-vital`]: id }} {...data}>
      <span className={cn("text-xs", tone === "flash" ? "font-medium text-accent" : tone === "danger" ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground")}>
        {caption ?? name}
      </span>
      <div className="flex w-full flex-wrap items-center justify-between gap-1 @max-[11rem]/vital:justify-evenly">
        {steps && <button type="button" className={STEP} aria-label={t("decrease", { name })} disabled={!onChange || current <= 0} onClick={() => write(current - 1)}>
          <Minus className="size-4" aria-hidden="true" />
        </button>}
        <div className="flex items-center justify-center @max-[11rem]/vital:order-first @max-[11rem]/vital:basis-full">
          {number ? number(defaultNumber) : defaultNumber}
        </div>
        {steps && <button type="button" className={STEP} aria-label={t("increase", { name })} disabled={!onChange || current >= top} onClick={() => write(current + 1)}>
          <Plus className="size-4" aria-hidden="true" />
        </button>}
      </div>
    </div>
  );
}
