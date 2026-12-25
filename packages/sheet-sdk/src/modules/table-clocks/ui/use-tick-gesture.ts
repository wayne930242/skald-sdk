"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";
import { useLongPress } from "@skald/sheet-sdk/components/ui/use-long-press";

/**
 * Click or tap ticks forward; right-click or a long press (touch or pen, the shared long press)
 * ticks back. A long press swallows the click that follows it, and moving away cancels it.
 */
export function useTickGesture(onTick: (delta: 1 | -1) => void, disabled = false) {
  // This press already ticked back: Android's contextmenu after the long press must not tick again.
  const ticked = useRef(false);
  const press = useLongPress(
    () => {
      ticked.current = true;
      onTick(-1);
    },
    { enabled: !disabled },
  );

  return {
    onClick: (event: MouseEvent) => {
      event.preventDefault();
      if (press.consumeLongPress()) {
        ticked.current = false;
        return;
      }
      if (!disabled) onTick(1);
    },
    onContextMenu: (event: MouseEvent) => {
      event.preventDefault();
      if (ticked.current) {
        ticked.current = false;
        return;
      }
      press.takeOverPress();
      if (!disabled) onTick(-1);
    },
    ...press.handlers,
    onPointerDown: (event: PointerEvent) => {
      ticked.current = false;
      press.handlers.onPointerDown(event);
    },
  };
}
