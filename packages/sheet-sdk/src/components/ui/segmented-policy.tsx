"use client";

import { useRef, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";

import { cn } from "@skald/sheet-sdk/lib/utils";

export type PolicyValue = "free" | "default" | "locked";

const ALL_POLICIES: readonly PolicyValue[] = ["free", "default", "locked"];

interface SegmentedPolicyProps {
  /** Accessible name of the group: what this policy applies to. */
  "aria-label": string;
  value: PolicyValue;
  onValueChange: (value: PolicyValue) => void;
  /** Which segments to offer, in order. Default: all three. */
  values?: readonly PolicyValue[];
  /** Override segment text, e.g. when a row needs a longer name. */
  labels?: Partial<Record<PolicyValue, string>>;
  /** Not pressable while saving; the selection stays visible. */
  disabled?: boolean;
  className?: string;
}

/**
 * Three-way control for a table-setup rule: free (the player chooses), default, locked. Each
 * segment is 44 high; the locked segment takes the accent colour. Every state has the same box,
 * and the focus outline is drawn outside it.
 */
export function SegmentedPolicy({ "aria-label": ariaLabel, value, onValueChange, values = ALL_POLICIES, labels, disabled, className }: SegmentedPolicyProps) {
  const t = useTranslations("common.policy");
  const refs = useRef(new Map<PolicyValue, HTMLButtonElement>());

  const move = (event: KeyboardEvent, from: PolicyValue) => {
    if (disabled) return;
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = values[(values.indexOf(from) + step + values.length) % values.length];
    onValueChange(next);
    refs.current.get(next)?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-slot="segmented-policy"
      className={cn("bg-muted inline-flex w-full max-w-sm items-center gap-0.5 rounded-full p-0.5", disabled && "opacity-60", className)}
    >
      {values.map((policy) => {
        const selected = policy === value;
        return (
          <button
            key={policy}
            ref={(element) => {
              if (element) refs.current.set(policy, element);
              else refs.current.delete(policy);
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            data-state={selected ? "on" : "off"}
            data-tone={policy}
            onClick={() => onValueChange(policy)}
            onKeyDown={(event) => move(event, policy)}
            className={cn(
              "text-muted-foreground flex min-h-11 min-w-11 flex-1 items-center justify-center rounded-full border border-transparent px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed",
              selected && "bg-background text-foreground shadow-xs",
              selected && policy === "locked" && "bg-accent/15 text-accent",
            )}
          >
            {labels?.[policy] ?? t(policy)}
          </button>
        );
      })}
    </div>
  );
}
