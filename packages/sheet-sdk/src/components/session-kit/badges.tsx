"use client";

import type { ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@skald/sheet-sdk/lib/utils";

import { dataAttributes, type DataAttributes } from "./data-attributes";

const CHIP = "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium [&>svg]:size-3 [&>svg]:shrink-0";

interface GmOnlyBadgeProps extends DataAttributes {
  /** The context's own wording (僅 GM 可見); default 只有 GM. */
  label?: string;
}

/** Marks something players cannot see, with the hidden eye. One colour per genre: `--entity-gm`. */
export function GmOnlyBadge({ label, ...rest }: GmOnlyBadgeProps) {
  const t = useTranslations("sessionKit");
  return (
    <span {...dataAttributes(rest)} data-slot="gm-only-badge" className={cn(CHIP, "bg-entity-gm text-entity-gm-foreground")}>
      <EyeOff aria-hidden="true" />
      {label ?? t("gmOnly")}
    </span>
  );
}

export type Tone = "positive" | "negative" | "neutral" | "accent";

const TONE: Record<Tone, string> = {
  positive: "bg-success/15 text-success",
  negative: "bg-destructive/15 text-destructive",
  neutral: "bg-muted text-muted-foreground",
  accent: "bg-accent/15 text-accent",
};

interface ToneChipProps extends DataAttributes {
  tone: Tone;
  /** The whole meaning on hover, when the chip shows a short form. */
  title?: string;
  /** A lead icon, sized by the chip. */
  children: ReactNode;
}

/** A status chip whose colour says good, bad, neutral or notable, from the genre's tokens. */
export function ToneChip({ tone, title, children, ...rest }: ToneChipProps) {
  return (
    <span {...dataAttributes(rest)} title={title} data-slot="tone-chip" data-tone={tone} className={cn(CHIP, "tabular-nums", TONE[tone])}>
      {children}
    </span>
  );
}

interface CountBadgeProps extends DataAttributes {
  value: number;
  /** The whole meaning for screen readers (3 位待審). */
  label: string;
}

/** A number that asks for attention (待審 3), in the accent colour. */
export function CountBadge({ value, label, ...rest }: CountBadgeProps) {
  return (
    <span
      {...dataAttributes(rest)}
      data-slot="count-badge"
      className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold tabular-nums text-accent-foreground"
    >
      <span aria-hidden>{value}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
