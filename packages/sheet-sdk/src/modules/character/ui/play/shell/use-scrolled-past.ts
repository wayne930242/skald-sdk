"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/**
 * Whether `ref` has scrolled out of view above the viewport (a phone's strip takes over from the
 * vitals card). Off without IntersectionObserver or when not `active`.
 */
export function useScrolledPast(ref: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!active || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, active]);
  return active && past;
}

/**
 * Whether the page has scrolled past `ref`, a marker just above a sticky bar: the bar is then stuck.
 * The host's own sticky header covers the top of the viewport (`--sheet-sticky-top`), so the bar
 * sticks below it. Off without IntersectionObserver or when not `active`.
 */
export function useStuckBelowMarker(ref: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [past, setPast] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!active || !element || typeof IntersectionObserver === "undefined") return;
    const top = Number.parseFloat(getComputedStyle(element).getPropertyValue("--sheet-sticky-top")) || 0;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) setPast(!entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? top));
      },
      { rootMargin: `${-top}px 0px 0px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, active]);
  return active && past;
}
