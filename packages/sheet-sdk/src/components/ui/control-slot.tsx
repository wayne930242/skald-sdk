"use client";

import * as React from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";

type RegisterSlot = (slot: HTMLElement | null) => void;

/**
 * A wrapper with something to put beside a field's control (the dice button) provides where to
 * hand over the slot; a field part that draws a label keeps one on its control's line.
 */
const ControlSlotContext = React.createContext<RegisterSlot | null>(null);
export const ControlSlotProvider = ControlSlotContext.Provider;

/** Whether a wrapper keeps something on this control's line, which an overlay button must not reach. */
export function useInControlSlot(): boolean {
  return React.useContext(ControlSlotContext) !== null;
}

/**
 * The control's own line beside or under its label. Without a wrapper asking, only the control.
 * `compact` is for plain text: the slot follows it at once instead of standing at the column's far end,
 * where it would seem to belong to the next column.
 */
export function ControlLine({ className, compact, children }: { className?: string; compact?: boolean; children: React.ReactNode }) {
  const register = React.useContext(ControlSlotContext);
  if (!register) return <>{children}</>;
  return (
    // Columns too narrow for the control's minimum and the slot wrap; equal columns wrap alike
    <div data-control-line className="flex flex-wrap items-center gap-1 self-stretch">
      <div className={cn("flex min-w-12", !compact && "flex-1", "flex-col", className)}>{children}</div>
      <div ref={register} className={cn(!compact && "ml-auto", "shrink-0 print:hidden [.view-mode-print_&]:hidden")} />
    </div>
  );
}
