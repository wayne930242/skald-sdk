"use client";

import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { FieldSelect, FieldSelectItem, FieldSelectTrigger } from "@skald/sheet-sdk/components/ui/field-select";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { SelectContent, SelectValue } from "@skald/sheet-sdk/components/ui/select";
import { cn } from "@skald/sheet-sdk/lib/utils";

/** Every control: 44 px high, full width on a phone. */
export const CONTROL = "min-h-11 w-full min-w-0";

/** A fresh row id: lower-case, so it reads as a stored key (`c-…` for a custom list's skills). */
export function newRowId(prefix: string): string {
  return `${prefix}${crypto.randomUUID().slice(0, 8)}`;
}

/** A labelled control with its problem, if any, under it. */
export function Field({ id, label, problem, className, children }: { id: string; label: string; problem?: string | null; className?: string; children: ReactNode }) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1", className)}>
      <label htmlFor={id} className="text-xs text-muted-foreground">{label}</label>
      {children}
      {problem ? <p id={`${id}-problem`} role="alert" className="text-xs text-destructive">{problem}</p> : null}
    </div>
  );
}

/** A whole number from `min` to `max`, or empty (`undefined`) when `empty` allows it. */
export function NumberField({ id, label, value, onChange, min, max, empty, disabled, className }: {
  id: string;
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min: number;
  max: number;
  /** The text an empty field stands for; without it, empty is a problem. */
  empty?: string;
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations("fateOptionsEditor");
  const bad = value === undefined ? empty === undefined : !Number.isSafeInteger(value) || value < min || value > max;
  return (
    <Field id={id} label={label} problem={bad ? t(value === undefined ? "required" : "number", { min, max }) : null} className={className}>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        className={CONTROL}
        disabled={disabled}
        placeholder={empty}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? `${id}-problem` : undefined}
        value={value === undefined || Number.isNaN(value) ? "" : String(value)}
        onChange={(event) => onChange(event.target.value === "" ? undefined : Number(event.target.value))}
      />
    </Field>
  );
}

/** A short name the GM gives (a skill, a condition, a tier). */
export function NameField({ id, label, value, onChange, disabled, className }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations("fateOptionsEditor");
  const bad = value.trim() === "";
  return (
    <Field id={id} label={label} problem={bad ? t("required") : null} className={className}>
      <Input
        id={id}
        className={CONTROL}
        maxLength={40}
        disabled={disabled}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? `${id}-problem` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** One of a few named values. */
export function ChoiceField<T extends string>({ id, label, value, options, onChange, disabled, className }: {
  id: string;
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Field id={id} label={label} className={className}>
      <FieldSelect value={value} disabled={disabled} onValueChange={(next) => onChange(next as T)}>
        <FieldSelectTrigger id={id} className={CONTROL}>
          <SelectValue />
        </FieldSelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <FieldSelectItem key={option.value} value={option.value}>{option.label}</FieldSelectItem>
          ))}
        </SelectContent>
      </FieldSelect>
    </Field>
  );
}

/** A yes-or-no rule. */
export function CheckField({ id, label, checked, onChange, disabled }: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-sm">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(next) => onChange(next === true)} />
      {label}
    </label>
  );
}

/**
 * Rows the GM adds and removes: a card per row on a phone, one line per row on wider screens.
 * `render` lays out one row's fields; rows add at the end, within `max`, and keep at least `min`.
 */
export function Rows<R>({ label, rows, render, onChange, make, min = 1, max, addLabel, disabled }: {
  label: string;
  rows: readonly R[];
  render: (row: R, index: number, change: (row: R) => void) => ReactNode;
  onChange: (rows: R[]) => void;
  make: () => R;
  min?: number;
  max: number;
  addLabel: string;
  disabled?: boolean;
}) {
  const t = useTranslations("fateOptionsEditor");
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <ol className="grid gap-2">
        {rows.map((row, index) => (
          <li key={index} role="group" aria-label={t("row", { index: index + 1 })}
            className="flex flex-wrap items-end gap-2 rounded-md border p-2 sm:flex-nowrap sm:rounded-none sm:border-0 sm:border-b sm:p-0 sm:pb-2">
            {render(row, index, (next) => onChange(rows.map((current, at) => (at === index ? next : current))))}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 shrink-0"
              disabled={disabled || rows.length <= min}
              aria-label={t("remove", { index: index + 1 })}
              onClick={() => onChange(rows.filter((_, at) => at !== index))}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" className="min-h-11 w-fit gap-2" disabled={disabled || rows.length >= max} onClick={() => onChange([...rows, make()])}>
        <Plus className="size-4" aria-hidden />
        {addLabel}
      </Button>
    </fieldset>
  );
}
