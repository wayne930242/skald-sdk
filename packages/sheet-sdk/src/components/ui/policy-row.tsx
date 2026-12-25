"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronRight, LockIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@skald/sheet-sdk/lib/utils";
import { SegmentedPolicy, type PolicyValue } from "./segmented-policy";

interface PolicyRowProps {
  label: string;
  /** One short line under the label. */
  hint?: string;
  policy: PolicyValue;
  onPolicyChange: (policy: PolicyValue) => void;
  /** Segments to offer; default all three. */
  policies?: readonly PolicyValue[];
  disabled?: boolean;
  warning?: string;
  /** The value control (select, input, checkboxes). It reads greyed, and cannot be edited, while the policy is free. */
  children: ReactNode;
  className?: string;
  /** `true` when `children` is a set of controls: the label then names the group. */
  group?: boolean;
  /** The id the value control carries, so the label points at it (ignored for a group). */
  controlId?: string;
  /** The row differs from the saved setup: a dot before the label. */
  dirty?: boolean;
  /** The label is already shown (a summary row above): keep it for assistive tech only. */
  labelHidden?: boolean;
}

/** The dot before a row that differs from the saved setup, with its text for assistive tech. */
export function DirtyDot({ dirty }: { dirty?: boolean }) {
  const t = useTranslations("common.policy");
  if (!dirty) return null;
  return (
    <span data-slot="dirty-dot" className="bg-accent absolute top-1/2 -left-3 size-1.5 -translate-y-1/2 rounded-full">
      <span className="sr-only">{t("unsaved")}</span>
    </span>
  );
}

/**
 * One table-setup rule: its label and hint, the three-way policy (自選 / 預設 / 鎖定) and the value
 * the GM sets. The label wraps to two lines at most; the segments are 44 high. While the policy is
 * 自選 the value cannot be edited; choosing 預設 or 鎖定 there moves the focus to the value.
 */
export function PolicyRow({
  label, hint, policy, onPolicyChange, policies, disabled, warning, children, className, group, controlId, dirty, labelHidden,
}: PolicyRowProps) {
  const t = useTranslations("common.policy");
  const labelId = useId();
  const hintId = useId();
  const valueRef = useRef<HTMLFieldSetElement>(null);
  const focusValue = useRef(false);
  useEffect(() => {
    if (!focusValue.current || policy === "free") return;
    focusValue.current = false;
    const target = (controlId ? document.getElementById(controlId) : null)
      ?? valueRef.current?.querySelector<HTMLElement>("input, select, textarea, button");
    target?.focus();
  }, [policy, controlId]);
  const choose = (next: PolicyValue) => {
    focusValue.current = policy === "free" && next !== "free";
    onPolicyChange(next);
  };
  const showHint = hint && !labelHidden;
  return (
    <div
      data-slot="policy-row"
      data-policy={policy}
      data-dirty={dirty || undefined}
      role={group ? "group" : undefined}
      aria-labelledby={group ? labelId : undefined}
      aria-describedby={showHint ? hintId : undefined}
      className={cn("relative grid gap-2 py-3", className)}
    >
      <DirtyDot dirty={dirty && !labelHidden} />
      <div className={cn("min-w-0", labelHidden && "sr-only")}>
        {group || !controlId ? (
          <span id={labelId} className="line-clamp-2 text-sm font-medium">{label}</span>
        ) : (
          <label id={labelId} htmlFor={controlId} className="line-clamp-2 text-sm font-medium">{label}</label>
        )}
        {showHint ? <p id={hintId} className="text-muted-foreground line-clamp-2 text-xs">{hint}</p> : null}
      </div>
      <SegmentedPolicy aria-label={t("rowLabel", { item: label })} value={policy} values={policies} disabled={disabled} onValueChange={choose} />
      <fieldset ref={valueRef} disabled={disabled || policy === "free"} className={cn("min-w-0", policy === "free" && "text-muted-foreground")}>
        {children}
      </fieldset>
      {warning ? <p className="text-destructive text-xs">{warning}</p> : null}
    </div>
  );
}

interface PolicySummaryRowProps {
  label: string;
  hint?: string;
  policy: PolicyValue;
  /** What a new card gets, in words: the value, or 玩家自選. */
  value: ReactNode;
  dirty?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warning?: string;
  /** The row's editor, shown while open (a `PolicyRow` with `labelHidden`). */
  children: ReactNode;
  /** The row's element id, for links that jump to it. */
  id?: string;
  /** Whether the policy shows as a tag (default); off where a row has no policy, only a value or none. */
  showTag?: boolean;
}

/**
 * A rule's compact row (SPEC 29/30): label, its policy tag, the value and a chevron. The whole row
 * is one 44-high button that opens the rule's editor under it.
 */
export function PolicySummaryRow({ label, hint, policy, value, dirty, open, onOpenChange, warning, children, id, showTag = true }: PolicySummaryRowProps) {
  const t = useTranslations("common.policy");
  const panelId = useId();
  return (
    <div id={id} data-slot="policy-summary-row" data-policy={policy} data-dirty={dirty || undefined} className="border-border/60 border-b last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
        className="relative flex min-h-11 w-full items-center gap-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span data-slot="policy-label" className="line-clamp-2 font-medium">{label}</span>
            {!showTag ? null : policy === "locked" ? (
              <span data-slot="policy-tag" className="bg-accent/15 text-accent inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs">
                <LockIcon className="size-3" aria-hidden />
                {t("locked")}
              </span>
            ) : policy === "default" ? (
              <span data-slot="policy-tag" className="bg-muted inline-flex items-center rounded-full px-2 py-0.5 text-xs">{t("default")}</span>
            ) : null}
          </span>
          {hint ? <span data-slot="policy-hint" className="text-muted-foreground line-clamp-2 text-xs">{hint}</span> : null}
        </span>
        <span className={cn("max-w-[45%] shrink-0 truncate", policy === "free" && "text-muted-foreground")}>{value}</span>
        <ChevronRight className={cn("text-muted-foreground size-4 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
        {/* Last, so the row's name still starts with its label. */}
        <DirtyDot dirty={dirty} />
      </button>
      {warning && !open ? <p className="text-destructive pb-2 text-xs">{warning}</p> : null}
      <div id={panelId} hidden={!open}>
        {open ? children : null}
      </div>
    </div>
  );
}
