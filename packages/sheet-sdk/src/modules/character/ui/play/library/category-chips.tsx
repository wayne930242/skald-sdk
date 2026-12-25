"use client";

import { cn } from "@skald/sheet-sdk/lib/utils";

export interface CategoryChip {
  id: string;
  label: string;
}

/** A library's category filter: one pressed chip, one scrolling row on a phone, wrapped from sm up. */
export function CategoryChips({ chips, value, onChange, label, single }: {
  chips: readonly CategoryChip[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  /** Keep one scrolling row at every width (a dialog that must leave room for its list). */
  single?: boolean;
}) {
  return (
    <div className={cn("-mx-1 flex shrink-0 gap-2 overflow-x-auto px-1 pb-1", !single && "sm:flex-wrap sm:overflow-visible")} role="group" aria-label={label}>
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          aria-pressed={value === chip.id}
          onClick={() => onChange(chip.id)}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm",
            value === chip.id ? "border-foreground bg-foreground font-medium text-background" : "border-border hover:bg-muted",
          )}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
