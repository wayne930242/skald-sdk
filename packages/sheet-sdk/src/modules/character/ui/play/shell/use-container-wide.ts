"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Container width from which a play view keeps a left column beside its tabs. */
export const PLAY_WIDE_PX = 880;

/**
 * Whether the element on `ref` is at least `widePx` wide: null until it was measured, so a view
 * renders its layout only once it knows which one it is.
 */
export function useContainerWide(widePx: number = PLAY_WIDE_PX): [RefObject<HTMLDivElement | null>, boolean | null] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [wide, setWide] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const apply = (width: number) => width > 0 && setWide(width >= widePx);
    apply(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) apply(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [widePx]);
  return [ref, wide];
}
