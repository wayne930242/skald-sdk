"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { Textarea } from "@skald/sheet-sdk/components/ui/textarea";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { SheetOptionCurrency, SheetOptionShapes } from "@skald/sheet-sdk/modules/systems";
import { DEFAULT_MAX_TEXT, fitsShape, isRecord, MAX_CURRENCY_SYMBOL } from "../domain/values";

/** Every text control of the editors: 44 px high, full width on a phone. */
export const CONTROL = "min-h-11 w-full";

export interface KindEditorProps<V> {
  readonly id: string;
  /** The item's name, for controls that carry no visible label of their own. */
  readonly label: string;
  readonly value: V;
  readonly onChange: (value: V) => void;
  readonly disabled?: boolean;
}

/** A row of 44-high radio buttons: a choice, a toggle's two states, a currency's side. */
export function Segments<T extends string | boolean>({ label, options, value, onChange, disabled }: {
  label: string;
  options: readonly { readonly value: T; readonly label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-h-11 min-w-11 rounded-md border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60",
              selected ? "border-primary bg-primary/10 font-medium" : "border-border bg-background",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function ChoiceEditor({ label, shape, value, onChange, disabled }: KindEditorProps<unknown> & { shape: SheetOptionShapes["choice"] }) {
  return <Segments label={label} options={shape.options} value={typeof value === "string" ? value : undefined} onChange={onChange} disabled={disabled} />;
}

export function ToggleEditor({ label, value, onChange, disabled }: KindEditorProps<unknown>) {
  const t = useTranslations("sheetOptions");
  const on = value === true;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-11 w-full max-w-xs items-center justify-between gap-3 rounded-md border border-border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span>{t(on ? "on" : "off")}</span>
      <span aria-hidden className={cn("inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors", on ? "bg-primary" : "bg-input")}>
        <span className={cn("size-4 rounded-full bg-background transition-transform", on && "translate-x-4")} />
      </span>
    </button>
  );
}

/** Why a number does not fit, in the reader's words; null when it does. */
function numberProblem(text: string, shape: SheetOptionShapes["number"], t: ReturnType<typeof useTranslations<"sheetOptions">>): string | null {
  const value = Number(text);
  if (text.trim() === "" || !Number.isFinite(value)) return t("errors.number");
  if (shape.integer && !Number.isInteger(value)) return t("errors.integer");
  const { min, max } = shape;
  if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
    if (min !== undefined && max !== undefined) return t("errors.between", { min, max });
    return min !== undefined ? t("errors.atLeast", { min }) : t("errors.atMost", { max: max! });
  }
  return null;
}

/**
 * Text that follows `value` from outside (a preset, an undo) but keeps what the GM is typing:
 * the draft is replaced only when it no longer stands for the value.
 */
export function useDraft(value: unknown, show: (value: unknown) => string, standsFor: (text: string, value: unknown) => boolean): [string, (text: string) => void] {
  const [draft, setDraft] = useState(() => show(value));
  const [source, setSource] = useState(value);
  if (source !== value) {
    setSource(value);
    if (!standsFor(draft, value)) setDraft(show(value));
  }
  return [draft, setDraft];
}

export function NumberEditor({ id, label, shape, value, onChange, disabled }: KindEditorProps<unknown> & { shape: SheetOptionShapes["number"] }) {
  const t = useTranslations("sheetOptions");
  const [draft, setDraft] = useDraft(
    value,
    (current) => (typeof current === "number" ? String(current) : ""),
    (text, current) => text.trim() !== "" && Number(text) === current,
  );
  const problem = numberProblem(draft, shape, t);
  return (
    <div className="grid gap-1">
      <Input
        id={id}
        type="number"
        inputMode={shape.integer ? "numeric" : "decimal"}
        aria-label={label}
        min={shape.min}
        max={shape.max}
        step={shape.step ?? (shape.integer ? 1 : "any")}
        disabled={disabled}
        aria-invalid={problem ? true : undefined}
        className={cn(CONTROL, "max-w-48")}
        value={draft}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          if (!numberProblem(text, shape, t)) onChange(Number(text));
        }}
      />
      {problem ? <p role="alert" className="text-destructive text-xs">{problem}</p> : null}
    </div>
  );
}

export function TextEditor({ id, label, shape, value, onChange, disabled }: KindEditorProps<unknown> & { shape: SheetOptionShapes["text"] }) {
  const max = shape.maxLength ?? DEFAULT_MAX_TEXT;
  const text = typeof value === "string" ? value : "";
  const props = { id, "aria-label": label, maxLength: max, disabled, value: text };
  return shape.multiline ? (
    <Textarea {...props} className={cn(CONTROL, "min-h-24")} onChange={(event) => onChange(event.target.value)} />
  ) : (
    <Input {...props} className={CONTROL} onChange={(event) => onChange(event.target.value)} />
  );
}

export function CurrencyEditor({ id, value, onChange, disabled }: KindEditorProps<unknown>) {
  const t = useTranslations("sheetOptions");
  const current: SheetOptionCurrency = isRecord(value) && typeof value.symbol === "string" && (value.position === "prefix" || value.position === "suffix")
    ? { symbol: value.symbol, position: value.position }
    : { symbol: "", position: "prefix" };
  const [symbol, setSymbol] = useDraft(current.symbol, (held) => String(held), (text, held) => text === held);
  const valid = fitsShape("currency", {}, { ...current, symbol });
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,8rem)_1fr] sm:items-end">
      <div className="grid gap-1">
        <label htmlFor={`${id}-symbol`} className="text-xs text-muted-foreground">{t("symbol")}</label>
        <Input
          id={`${id}-symbol`}
          maxLength={MAX_CURRENCY_SYMBOL}
          disabled={disabled}
          aria-invalid={valid ? undefined : true}
          className={CONTROL}
          value={symbol}
          onChange={(event) => {
            const next = event.target.value;
            setSymbol(next);
            if (fitsShape("currency", {}, { ...current, symbol: next })) onChange({ ...current, symbol: next });
          }}
        />
      </div>
      <div className="grid gap-1">
        <span className="text-xs text-muted-foreground">{t("position")}</span>
        <Segments
          label={t("position")}
          options={[{ value: "prefix", label: t("prefix") }, { value: "suffix", label: t("suffix") }]}
          value={current.position}
          disabled={disabled}
          onChange={(position) => onChange({ symbol: symbol.trim() === "" ? current.symbol : symbol, position })}
        />
      </div>
      {valid ? null : <p role="alert" className="text-destructive text-xs sm:col-span-2">{t("errors.symbol", { max: MAX_CURRENCY_SYMBOL })}</p>}
    </div>
  );
}
