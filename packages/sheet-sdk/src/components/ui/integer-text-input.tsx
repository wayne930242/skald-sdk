"use client";

import type { ComponentProps, KeyboardEvent } from "react";
import { Input } from "./input";
import { arrowTarget, readArrowHold } from "./key-hold";

/**
 * Give a text box a numeric step only while it holds a standalone integer: ↑/↓ one, Shift ten,
 * and a held key speeds up like a held − / + button (see key-hold).
 */
export function stepIntegerText(event: KeyboardEvent<HTMLInputElement>, change: (value: string) => void) {
  const input = event.currentTarget;
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  if (input.type !== "text" || input.disabled || input.readOnly) return;
  if (event.defaultPrevented || event.nativeEvent.isComposing) return;

  const text = input.value.trim();
  if (!/^[+-]?\d+$/.test(text)) return;
  const value = Number(text);
  if (!Number.isSafeInteger(value)) return;
  const move = readArrowHold(input, event);
  if (!move) return;
  if (move === "skip") {
    event.preventDefault();
    return;
  }
  const min = input.min === "" ? -Infinity : Number(input.min);
  const max = input.max === "" ? Infinity : Number(input.max);
  const next = Math.max(min, Math.min(max, arrowTarget(value, 1, move)));
  // At a limit the key is left to the caret, as it was before stepping existed.
  if (!Number.isSafeInteger(next) || next === value) return;
  event.preventDefault();
  change(String(next));
}

interface IntegerTextInputProps extends Omit<ComponentProps<typeof Input>, "onChange" | "type"> {
  onValueChange: (value: string) => void;
}

/** For amounts that also accept expressions or units; native number inputs already step. */
export function IntegerTextInput({ onValueChange, onKeyDown, ...props }: IntegerTextInputProps) {
  return (
    <Input {...props} type="text"
      onChange={(event) => onValueChange(event.target.value)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        stepIntegerText(event, onValueChange);
      }}
    />
  );
}
