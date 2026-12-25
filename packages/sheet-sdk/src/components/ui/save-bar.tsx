"use client";

import { AlertTriangleIcon, CheckIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { cn } from "@skald/sheet-sdk/lib/utils";

export type SaveBarState = "idle" | "dirty" | "invalid" | "saving" | "failed" | "saved";

/** How long the "saved" confirmation stays before the bar collapses. */
export const SAVED_VISIBLE_MS = 2000;

interface SaveBarProps {
  /** `idle` renders nothing. */
  state: SaveBarState;
  /** Unsaved items (dirty, saving, failed) or fields to fix (invalid). */
  count?: number;
  /** Second line while dirty: which items changed. Hidden on phones. */
  detail?: string;
  /** Why saving failed, e.g. the network message. */
  errorDetail?: string;
  onSave: () => void;
  onReset: () => void;
  /** Retry after a failure; defaults to `onSave`. */
  onRetry?: () => void;
  /** Called once, `SAVED_VISIBLE_MS` after `saved` appeared, when the bar collapses; reset the host state here. */
  onSavedElapsed?: () => void;
  saveLabel?: string;
  /** Another write runs (e.g. a retry of one item): both buttons wait for it. */
  busy?: boolean;
  className?: string;
}

const BAR_BOX = "flex h-[4.5rem] w-full items-center gap-3 border-t px-4";
const BUTTON_BOX = "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Bottom bar of a settings drawer. Appears with unsaved changes; every state has the same box so
 * the form above does not jump when the state changes.
 */
export function SaveBar({ state, count = 0, detail, errorDetail, onSave, onReset, onRetry, onSavedElapsed, saveLabel, busy: elsewhere = false, className }: SaveBarProps) {
  const t = useTranslations("common.saveBar");
  const [collapsed, setCollapsed] = useState(false);
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    setCollapsed(false);
  }
  const elapsed = useRef(onSavedElapsed);
  useEffect(() => {
    elapsed.current = onSavedElapsed;
  }, [onSavedElapsed]);

  useEffect(() => {
    if (state !== "saved") return;
    const timer = setTimeout(() => {
      setCollapsed(true);
      elapsed.current?.();
    }, SAVED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  if (state === "idle" || (state === "saved" && collapsed)) return null;

  const busy = state === "saving";
  const locked = busy || elsewhere;
  const buttons = (
    <>
      <button
        type="button"
        onClick={onReset}
        disabled={locked}
        className={cn(BUTTON_BOX, "bg-secondary text-secondary-foreground hover:bg-secondary/80")}
      >
        {t("reset")}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={locked || state === "invalid"}
        className={cn(BUTTON_BOX, "bg-primary text-primary-foreground hover:bg-primary/90")}
      >
        {saveLabel ?? t("save")}
      </button>
    </>
  );

  if (state === "failed") {
    return (
      <div data-slot="save-bar" data-state="failed" role="alert" className={cn(BAR_BOX, "bg-destructive/10 border-destructive/30", className)}>
        <AlertTriangleIcon className="text-destructive size-5 shrink-0" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-destructive truncate text-sm font-medium">{t("failed")}</span>
          {errorDetail ? <span className="text-muted-foreground truncate text-xs">{errorDetail}</span> : null}
        </div>
        <button type="button" onClick={onRetry ?? onSave} disabled={elsewhere} className={cn(BUTTON_BOX, "bg-primary text-primary-foreground hover:bg-primary/90")}>
          {t("retry")}
        </button>
      </div>
    );
  }

  if (state === "saved") {
    return (
      <div data-slot="save-bar" data-state="saved" role="status" className={cn(BAR_BOX, "bg-card text-success", className)}>
        <CheckIcon className="size-5 shrink-0" aria-hidden />
        <span className="text-sm font-medium">{t("saved")}</span>
      </div>
    );
  }

  return (
    <div data-slot="save-bar" data-state={state} role="status" aria-busy={busy} className={cn(BAR_BOX, "bg-card", className)}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 text-sm font-medium">
          {busy ? (
            <Loader2Icon className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
          ) : (
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", state === "invalid" ? "bg-destructive" : "bg-accent")} />
          )}
          <span className="truncate">{busy ? t("saving") : state === "invalid" ? t("invalid", { count }) : t("unsaved", { count })}</span>
        </span>
        {detail && state === "dirty" ? <span className="text-muted-foreground hidden truncate text-xs md:block">{detail}</span> : null}
      </div>
      {buttons}
    </div>
  );
}
