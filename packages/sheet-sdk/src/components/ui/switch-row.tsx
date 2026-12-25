"use client";

import { LockIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { cn } from "@skald/sheet-sdk/lib/utils";

interface SwitchRowProps {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** A value the system fixes: shows a lock and `lockedLabel` instead of a switch, and cannot be toggled. */
  locked?: boolean;
  /** Text next to the lock; default says the row is always on (or off), following `checked`. */
  lockedLabel?: ReactNode;
  className?: string;
}

const ROW_BOX = "flex min-h-11 w-full items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-sm";

function RowText({ label, labelId, description, descriptionId }: { label: ReactNode; labelId: string; description?: ReactNode; descriptionId: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span id={labelId} className="font-medium">
        {label}
      </span>
      {description ? (
        <span id={descriptionId} className="text-muted-foreground text-xs">
          {description}
        </span>
      ) : null}
    </span>
  );
}

/**
 * A settings row whose whole width is the switch: press the label or the track. The locked variant
 * is for values a system fixes, so they read as settled rather than as a disabled toggle.
 */
export function SwitchRow({ label, description, checked, onCheckedChange, disabled, locked, lockedLabel, className }: SwitchRowProps) {
  const t = useTranslations("common.switchRow");
  const labelId = useId();
  const descriptionId = useId();

  if (locked) {
    return (
      <div data-slot="switch-row" data-locked="true" className={cn(ROW_BOX, "text-muted-foreground", className)}>
        <RowText label={label} labelId={labelId} description={description} descriptionId={descriptionId} />
        <span className="flex shrink-0 items-center gap-1.5 text-xs">
          <LockIcon className="size-3.5" aria-hidden />
          {lockedLabel ?? (checked ? t("alwaysOn") : t("alwaysOff"))}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      data-slot="switch-row"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={description ? descriptionId : undefined}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        ROW_BOX,
        "hover:bg-muted/60 active:bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      <RowText label={label} labelId={labelId} description={description} descriptionId={descriptionId} />
      <span
        aria-hidden
        data-state={checked ? "checked" : "unchecked"}
        className="data-[state=checked]:bg-primary data-[state=unchecked]:bg-input/60 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors"
      >
        <span
          data-state={checked ? "checked" : "unchecked"}
          className="bg-background block size-5 rounded-full shadow-xs transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0 motion-reduce:transition-none"
        />
      </span>
    </button>
  );
}
