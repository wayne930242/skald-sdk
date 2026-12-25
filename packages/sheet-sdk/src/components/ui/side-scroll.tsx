"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@skald/sheet-sdk/lib/utils";

/** The scroll geometry of a row that scrolls sideways. */
export interface SideScrollBox {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

/** Which ends of a sideways-scrolling row hide content. */
export function hiddenSides(box: SideScrollBox): { back: boolean; forward: boolean } {
  const max = box.scrollWidth - box.clientWidth;
  return { back: box.scrollLeft > 1, forward: max - box.scrollLeft > 1 };
}

/** One wheel event, as `WheelEvent` reports it. */
export interface SideScrollWheel {
  deltaX: number;
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages (`WheelEvent.DOM_DELTA_*`). */
  deltaMode: number;
  shiftKey: boolean;
}

const LINE_PX = 16;

/**
 * How far a plain vertical wheel should move the row sideways, or `null` to leave the event to the
 * page: a sideways gesture (trackpad, tilt wheel, shift+wheel) the browser already scrolls, a row
 * with nothing hidden that way, or a row already at the end the wheel points to, so the page or
 * the chat above keeps scrolling past it.
 */
export function wheelSideways(box: SideScrollBox, wheel: SideScrollWheel): number | null {
  if (wheel.shiftKey || wheel.deltaY === 0 || Math.abs(wheel.deltaX) >= Math.abs(wheel.deltaY)) return null;
  const sides = hiddenSides(box);
  if (wheel.deltaY > 0 ? !sides.forward : !sides.back) return null;
  const unit = wheel.deltaMode === 1 ? LINE_PX : wheel.deltaMode === 2 ? box.clientWidth : 1;
  return wheel.deltaY * unit;
}

/** How much of the row's width one press of ‹ or › scrolls. */
const STEP = 0.7;
const MIN_STEP_PX = 120;

/**
 * A row that scrolls sideways (a mouse without a sideways wheel must reach every chip): a vertical wheel over it scrolls it sideways while it can, and `hidden` says which ends
 * hide content, for ‹ › buttons there. Kept current as the row scrolls, resizes or changes.
 */
export function useSideScroll(ref: RefObject<HTMLElement | null>) {
  const [hidden, setHidden] = useState({ back: false, forward: false });
  const measure = useCallback(() => {
    const row = ref.current;
    if (!row) return;
    const next = hiddenSides(row);
    setHidden((previous) => (previous.back === next.back && previous.forward === next.forward ? previous : next));
  }, [ref]);

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    measure();
    // Not React's onWheel: that listener is passive, and only an active one may keep the page still.
    const onWheel = (event: WheelEvent) => {
      const left = wheelSideways(row, event);
      if (left === null) return;
      event.preventDefault();
      row.scrollLeft += left;
    };
    row.addEventListener("wheel", onWheel, { passive: false });
    row.addEventListener("scroll", measure, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(row);
    for (const child of Array.from(row.children)) resize?.observe(child);
    const mutation = typeof MutationObserver === "undefined" ? null : new MutationObserver(measure);
    mutation?.observe(row, { childList: true });
    return () => {
      row.removeEventListener("wheel", onWheel);
      row.removeEventListener("scroll", measure);
      resize?.disconnect();
      mutation?.disconnect();
    };
  }, [ref, measure]);

  const scroll = useCallback((direction: -1 | 1) => {
    const row = ref.current;
    row?.scrollBy({ left: direction * Math.max(MIN_STEP_PX, row.clientWidth * STEP), behavior: "smooth" });
  }, [ref]);

  return { hidden, scroll, measure };
}

/**
 * The ‹ or › at an end of a sideways row that hides content (the session panel's tab row): it
 * scrolls the hidden part into view. For the pointer only; the keyboard reaches every item in the
 * row itself, so it stays out of the tab order. Place it in a `relative` box around the row.
 */
export function SideScrollButton({ side, label, onClick, className, ...rest }: {
  side: "back" | "forward";
  label: string;
  onClick: () => void;
  className?: string;
  "data-testid"?: string;
  /** For a row whose items are the controls and say it all (the chat's dice). */
  "aria-hidden"?: true;
}) {
  const Icon = side === "back" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-side-scroll={side}
      onClick={onClick}
      tabIndex={-1}
      {...rest}
      className={cn(
        "absolute inset-y-0 z-10 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground",
        side === "back"
          ? "left-0 bg-gradient-to-r from-card from-60% to-transparent"
          : "right-0 bg-gradient-to-l from-card from-60% to-transparent",
        className,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
