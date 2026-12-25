"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { keyboardStep } from "../../domain/board-layout";
import type { Position } from "../../domain/model";

const ARROWS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as const;

/**
 * What a key does to a focused card: an arrow moves it one cell (a card's width with Shift),
 * Enter opens it; anything else is not the board's.
 */
export function keyAction(position: Position, key: string, shift: boolean): { move: Position } | "open" | null {
  if (key === "Enter") return "open";
  const arrow = ARROWS[key as keyof typeof ARROWS];
  return arrow ? { move: keyboardStep(position, arrow, shift) } : null;
}

/** How long the keys rest before a keyboard move is sent: holding an arrow sends one command. */
export const KEY_SETTLE_MS = 400;

/**
 * Moving a focused card with the keys. Every step shows at once (`onStep`); the board sends one
 * `onCommit` per card once the keys rest, or when focus leaves it.
 */
export function useBoardKeys({ enabled, onStep, onCommit, onOpen }: {
  enabled: boolean;
  onStep: (key: string, position: Position) => void;
  onCommit: (key: string, position: Position) => void;
  onOpen: (key: string) => void;
}) {
  const pending = useRef<{ key: string; position: Position; timer: ReturnType<typeof setTimeout> } | null>(null);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  }, [onCommit]);

  const flush = () => {
    const current = pending.current;
    if (!current) return;
    clearTimeout(current.timer);
    pending.current = null;
    commit.current(current.key, current.position);
  };
  useEffect(() => () => flush(), []);

  const handlers = (key: string, position: Position) => ({
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.target !== event.currentTarget) return;
      const from = pending.current?.key === key ? pending.current.position : position;
      const action = keyAction(from, event.key, event.shiftKey);
      if (action === null || (action !== "open" && !enabled)) return;
      event.preventDefault();
      if (action === "open") {
        flush();
        onOpen(key);
        return;
      }
      if (pending.current && pending.current.key !== key) flush();
      if (pending.current) clearTimeout(pending.current.timer);
      onStep(key, action.move);
      pending.current = { key, position: action.move, timer: setTimeout(flush, KEY_SETTLE_MS) };
    },
    onBlur() {
      if (pending.current?.key === key) flush();
    },
  });

  return { handlers };
}
