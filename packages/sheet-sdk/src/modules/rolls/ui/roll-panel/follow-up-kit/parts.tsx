"use client";

import type { ReactNode } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { cn } from "@skald/sheet-sdk/lib/utils";

/** An applied change and its optional undo button. */
export function AppliedRow({
  marker,
  undoLabel,
  title,
  detail,
  undone,
  canUndo,
  onUndo,
}: {
  title: ReactNode;
  detail: ReactNode;
  undone: boolean;
  canUndo: boolean;
  onUndo: () => void;
  marker: string;
  undoLabel: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-3" {...{ [`data-${marker}-applied`]: true }}>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-semibold tabular-nums">{title}</p>
        <p
          className={cn(
            "text-sm tabular-nums",
            undone ? "text-muted-foreground line-through" : "text-emerald-700 dark:text-emerald-400",
          )}
        >
          {detail}
        </p>
      </div>
      {canUndo && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={undone}
          onClick={onUndo}
          className="min-h-11 shrink-0 rounded-full px-4 md:min-h-9"
          {...{ [`data-${marker}-undo`]: true }}
        >
          {undoLabel}
        </Button>
      )}
    </div>
  );
}

/** A follow-up prompt, with its tone and data attributes chosen by the caller. */
export function PromptBox({
  tone = "warn",
  title,
  children,
  ...rest
}: {
  tone?: "warn" | "risk";
  title: ReactNode;
  children?: ReactNode;
} & Record<`data-${string}`, string | boolean>) {
  return (
    <div
      {...rest}
      className={cn(
        "space-y-2 rounded-lg border p-3",
        tone === "risk"
          ? "border-red-500/60 bg-red-500/10"
          : "border-amber-500/60 bg-amber-500/10",
      )}
    >
      <p
        className={cn(
          "text-sm font-semibold",
          tone === "risk" ? "text-red-700 dark:text-red-300" : "text-amber-800 dark:text-amber-300",
        )}
      >
        {title}
      </p>
      {children}
    </div>
  );
}

export const ACTION_BUTTON_CLASS = "min-h-11 w-full rounded-full md:min-h-9";
