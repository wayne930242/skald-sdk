"use client";

import { useRef, useState, type PointerEvent } from "react";
import { clamp } from "../../domain/board-layout";
import type { Position } from "../../domain/model";

/** How far a pointer travels before a press becomes a drag (a shorter one is a tap). */
export const DRAG_THRESHOLD = 4;

/** The cell a card dropped `dx`, `dy` pixels away from `start` lands on, kept on the board. */
export function dropPosition(start: Position, dx: number, dy: number, cell: { width: number; height: number }): Position {
  return clamp({ x: start.x + Math.round(dx / cell.width), y: start.y + Math.round(dy / cell.height) });
}

export interface BoardDrag {
  readonly key: string;
  readonly dx: number;
  readonly dy: number;
}

/**
 * Dragging a card with a pointer: the card follows the pointer, and only letting go sends anything
 * (one `onDrop` with the cell it lands on, when that differs from where it started). A press that
 * does not travel is a tap.
 */
export function useBoardDrag({ enabled, cell, onDrop, onTap }: {
  enabled: boolean;
  /** The board's cell size in pixels, read when a drag ends. */
  cell: () => { width: number; height: number };
  onDrop: (key: string, position: Position) => void;
  onTap: (key: string) => void;
}) {
  const [drag, setDrag] = useState<BoardDrag | null>(null);
  const press = useRef<{ key: string; start: Position; x: number; y: number; moved: boolean } | null>(null);

  const handlers = (key: string, start: Position) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return;
      press.current = { key, start, x: event.clientX, y: event.clientY, moved: false };
      if (enabled) event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const current = press.current;
      if (!enabled || !current || current.key !== key) return;
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      if (!current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      current.moved = true;
      setDrag({ key, dx, dy });
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const current = press.current;
      press.current = null;
      setDrag(null);
      if (!current || current.key !== key) return;
      if (!current.moved) {
        onTap(key);
        return;
      }
      const to = dropPosition(current.start, event.clientX - current.x, event.clientY - current.y, cell());
      if (to.x !== current.start.x || to.y !== current.start.y) onDrop(key, to);
    },
    onPointerCancel() {
      press.current = null;
      setDrag(null);
    },
  });

  return { drag, handlers };
}
