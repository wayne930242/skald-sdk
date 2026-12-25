"use client";

import * as React from "react";

/** How long a still press must last to count as a long press. */
export const LONG_PRESS_MS = 500;
/** Moving further than this means the finger is scrolling: the long press is cancelled. */
const MOVE_TOLERANCE_PX = 10;

export interface LongPressPoint {
  x: number;
  y: number;
}

export function movedPastLongPress(start: LongPressPoint, event: React.PointerEvent): boolean {
  return Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX;
}

export interface LongPressOptions {
  /** Off: presses do nothing, and no click is swallowed. */
  enabled: boolean;
  /**
   * Also hold the mouse's main button. Roll targets do; menus and clock faces leave the mouse to
   * right-click and listen to touch and pen only.
   */
  mouse?: boolean;
  /** A draggable host takes over at this distance, including the boundary. */
  dragThreshold?: number;
}

export interface LongPressHandlers {
  onPointerDown: (event: React.PointerEvent) => void;
  onPointerMove: (event: React.PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
}

/**
 * The app's one long press: a still press of 500 ms calls `onLongPress` with the point the
 * press started at.
 *
 * - Moving more than 10 px, letting go, leaving the element, or the browser taking the gesture over
 *   (`pointercancel`, as when a scroll starts) cancels it.
 * - The browser still sends a click when a long press is released: `consumeLongPress()`, called at
 *   the top of that click, returns true once, so the caller skips its tap action.
 * - Android sends `contextmenu` during a long press: `takeOverPress()` cancels the timer and counts
 *   the press as a long press, so its release is not also a tap.
 */
export function useLongPress(
  onLongPress: (at: LongPressPoint) => void,
  { enabled, mouse = false, dragThreshold }: LongPressOptions,
): { handlers: LongPressHandlers; consumeLongPress: () => boolean; takeOverPress: () => void; isPressHandled: () => boolean } {
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = React.useRef<LongPressPoint | null>(null);
  const firedRef = React.useRef(false);
  const callbackRef = React.useRef(onLongPress);

  React.useEffect(() => {
    callbackRef.current = onLongPress;
  }, [onLongPress]);

  const cancel = React.useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    startRef.current = null;
  }, []);

  React.useEffect(() => cancel, [cancel]);

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent) => {
      firedRef.current = false;
      cancel();
      if (!enabled || (event.pointerType === "mouse" && !mouse)) return;
      // A right click is the context menu's
      if (event.button !== 0) return;
      const start = { x: event.clientX, y: event.clientY };
      startRef.current = start;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        startRef.current = null;
        firedRef.current = true;
        callbackRef.current(start);
      }, LONG_PRESS_MS);
    },
    [cancel, enabled, mouse],
  );

  const onPointerMove = React.useCallback(
    (event: React.PointerEvent) => {
      const start = startRef.current;
      if (!start) return;
      if (movedPastLongPress(start, event) || (dragThreshold !== undefined && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= dragThreshold)) cancel();
    },
    [cancel, dragThreshold],
  );

  /** Call at the top of a click: true (once) when that click ended a long press. */
  const consumeLongPress = React.useCallback(() => {
    const fired = firedRef.current;
    firedRef.current = false;
    return fired;
  }, []);

  /** A press in progress was taken over (by `contextmenu`): stop the timer, count it as a long press. */
  const takeOverPress = React.useCallback(() => {
    if (!timerRef.current) return;
    cancel();
    firedRef.current = true;
  }, [cancel]);

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
    },
    consumeLongPress,
    takeOverPress,
    // A late context menu must not consume the flag reserved for the release click.
    isPressHandled: () => firedRef.current,
  };
}
