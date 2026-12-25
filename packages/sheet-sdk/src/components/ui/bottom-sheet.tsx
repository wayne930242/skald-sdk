"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { XIcon } from "lucide-react";
import { createElement, useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";

import { DialogModalScope } from "@skald/sheet-sdk/components/ui/dialog";
import { useFocusReturn } from "@skald/sheet-sdk/components/ui/use-focus-return";
import { cn } from "@skald/sheet-sdk/lib/utils";

export type BottomSheetSnap = "peek" | "half" | "full";

const SNAP_ORDER: readonly BottomSheetSnap[] = ["peek", "half", "full"];
/** Movement under this many pixels is a tap, not a drag. */
const TAP_SLOP_PX = 6;
/** How far a flick may carry the sheet past where the finger let go. */
const MAX_FLING_PX = 100;

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Keep the title for screen readers only. */
  hideTitle?: boolean;
  /**
   * `heading` (default): the title is the sheet's h2. `label`: it only names the sheet, for content
   * that brings its own h2 (a session tab's `TabHeader`).
   */
  titleAs?: "heading" | "label";
  description?: ReactNode;
  /** Current height step, controlled. Leave out (with `defaultSnap`) to let the sheet keep it. */
  snap?: BottomSheetSnap;
  defaultSnap?: BottomSheetSnap;
  onSnapChange?: (snap: BottomSheetSnap) => void;
  /** Steps this sheet offers. One step makes the handle plain decoration. */
  snaps?: readonly BottomSheetSnap[];
  /** Pixels kept free at the top for the full step (the top bar). */
  topOffset?: number;
  /** Height of the peek step in pixels. */
  peekHeight?: number;
  /** Height of the half step as a share of the viewport. */
  halfRatio?: number;
  /** `false` leaves the page behind usable: no dimming, outside presses do not close, focus is not taken. */
  modal?: boolean;
  /** With portalled panel children, only a press on this sheet's own backdrop is outside. */
  dismissOnBackdropOnly?: boolean;
  /** Pinned under the scrolling body, e.g. a `SaveBar`. */
  footer?: ReactNode;
  /** Where focus goes after closing when the opener is gone (default: the element focused at open). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /**
   * Where the sheet renders (default: `<body>`). A host with its own theme tokens passes its
   * themed root so the sheet keeps them.
   */
  container?: HTMLElement | null;
  children: ReactNode;
  className?: string;
}

function useViewportHeight() {
  const [height, setHeight] = useState(() => (typeof window === "undefined" ? 800 : window.innerHeight));
  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return height;
}

/**
 * Bottom sheet with peek, half and full height steps. Only the handle drags or taps (so the body
 * keeps its own scrolling); the arrow keys move a focused handle. Esc, the dimmed area and the
 * close button all ask the host to close; one confirm dialog may stack on top.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  hideTitle,
  titleAs = "heading",
  description,
  snap,
  defaultSnap,
  onSnapChange,
  snaps = SNAP_ORDER,
  topOffset = 0,
  peekHeight = 160,
  halfRatio = 0.64,
  modal = true,
  dismissOnBackdropOnly = false,
  footer,
  returnFocusRef,
  container,
  children,
  className,
}: BottomSheetProps) {
  const t = useTranslations("common");
  const focusReturn = useFocusReturn(returnFocusRef);
  const backdrop = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const viewport = useViewportHeight();

  const allowed = SNAP_ORDER.filter((step) => snaps.includes(step));
  const [innerSnap, setInnerSnap] = useState<BottomSheetSnap>(defaultSnap ?? allowed[0]);
  const wanted = snap ?? innerSnap;
  const current = allowed.includes(wanted) ? wanted : allowed[0];
  const index = allowed.indexOf(current);

  const heightOf = useCallback(
    (step: BottomSheetSnap) => {
      const full = Math.max(peekHeight, viewport - topOffset);
      if (step === "full") return full;
      if (step === "half") return Math.min(full, Math.max(peekHeight, Math.round(viewport * halfRatio)));
      return peekHeight;
    },
    [halfRatio, peekHeight, topOffset, viewport],
  );

  const height = useMotionValue(heightOf(current));
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ startY: number; startHeight: number; lastY: number; lastAt: number; velocity: number; moved: boolean } | null>(null);

  const settle = useCallback(
    (to: number) => {
      animate(height, to, reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 42 });
    },
    [height, reducedMotion],
  );

  useEffect(() => {
    if (!gesture.current) settle(heightOf(current));
  }, [current, heightOf, settle]);

  const choose = (next: BottomSheetSnap) => {
    if (next === current) return;
    if (snap === undefined) setInnerSnap(next);
    onSnapChange?.(next);
  };
  const cycle = () => choose(allowed[(index + 1) % allowed.length]);

  const onKeyDown = (event: KeyboardEvent) => {
    const target =
      event.key === "ArrowUp" ? allowed[Math.min(index + 1, allowed.length - 1)]
      : event.key === "ArrowDown" ? allowed[Math.max(index - 1, 0)]
      : event.key === "Home" ? allowed[0]
      : event.key === "End" ? allowed[allowed.length - 1]
      : null;
    if (target) {
      event.preventDefault();
      choose(target);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      cycle();
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic pointers cannot be captured; the drag still works through bubbling.
    }
    gesture.current = { startY: event.clientY, startHeight: height.get(), lastY: event.clientY, lastAt: event.timeStamp, velocity: 0, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const delta = g.startY - event.clientY;
    if (!g.moved && Math.abs(delta) < TAP_SLOP_PX) return;
    if (!g.moved) setDragging(true);
    g.moved = true;
    const elapsed = Math.max(event.timeStamp - g.lastAt, 16);
    g.velocity = (g.lastY - event.clientY) / elapsed;
    g.lastY = event.clientY;
    g.lastAt = event.timeStamp;
    height.set(Math.min(heightOf(allowed[allowed.length - 1]), Math.max(heightOf(allowed[0]), g.startHeight + delta)));
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    setDragging(false);
    if (!g) return;
    if (!g.moved) {
      cycle();
      return;
    }
    const fling = Math.max(-MAX_FLING_PX, Math.min(MAX_FLING_PX, g.velocity * 120));
    const projected = height.get() + fling;
    const nearest = allowed.reduce((best, step) => (Math.abs(heightOf(step) - projected) < Math.abs(heightOf(best) - projected) ? step : best), allowed[0]);
    if (nearest === current) settle(heightOf(current));
    else choose(nearest);
  };

  const onPointerCancel = () => {
    gesture.current = null;
    setDragging(false);
    settle(heightOf(current));
  };

  const interactive = allowed.length > 1;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={modal}>
      <DialogPrimitive.Portal container={container ?? undefined}>
        {modal ? (
          <DialogPrimitive.Overlay
            ref={backdrop}
            data-slot="bottom-sheet-overlay"
            className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/40 motion-reduce:animate-none"
          />
        ) : null}
        <DialogPrimitive.Content
          asChild
          {...(description ? {} : { "aria-describedby": undefined })}
          onInteractOutside={(event) => {
            if (!modal || (dismissOnBackdropOnly && event.target !== backdrop.current)) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            focusReturn.remember();
            if (!modal) event.preventDefault();
          }}
          onCloseAutoFocus={focusReturn.restore}
        >
          <motion.div
            data-slot="bottom-sheet"
            data-snap={current}
            style={{ height }}
            className={cn(
              "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-2xl border-t shadow-lg duration-300 motion-reduce:animate-none",
              className,
            )}
          >
            {interactive ? (
              <div
                role="slider"
                tabIndex={0}
                aria-label={t("drawer.resize")}
                aria-orientation="vertical"
                aria-valuemin={0}
                aria-valuemax={allowed.length - 1}
                aria-valuenow={index}
                aria-valuetext={t(`drawer.snap.${current}`)}
                data-dragging={dragging || undefined}
                onKeyDown={onKeyDown}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                className="group/handle flex min-h-11 w-full shrink-0 cursor-grab touch-none items-center justify-center rounded-t-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[dragging]:cursor-grabbing"
              >
                <span aria-hidden className="bg-muted-foreground/40 group-data-[dragging]/handle:bg-foreground h-1 w-10 rounded-full transition-colors" />
              </div>
            ) : (
              <div aria-hidden className="flex h-5 shrink-0 items-center justify-center">
                <span className="bg-muted-foreground/40 h-1 w-10 rounded-full" />
              </div>
            )}
            <div data-mini-clear="" className="flex shrink-0 items-center justify-between gap-2 pr-1 pl-4">
              <DialogPrimitive.Title asChild>
                {createElement(titleAs === "heading" ? "h2" : "p", { "data-slot": "bottom-sheet-title", className: cn("truncate text-base font-semibold", hideTitle && "sr-only") }, title)}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close
                aria-label={t("close")}
                className="text-muted-foreground hover:text-foreground ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <XIcon className="size-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            {description ? <DialogPrimitive.Description className="text-muted-foreground px-4 text-sm">{description}</DialogPrimitive.Description> : null}
            <div data-slot="bottom-sheet-body" className="min-h-0 flex-1 overflow-y-auto px-4 pb-[env(safe-area-inset-bottom)]">
              <DialogModalScope modal={modal}>{children}</DialogModalScope>
            </div>
            {footer ? <div data-mini-clear="" className="shrink-0 pb-[env(safe-area-inset-bottom)]">{footer}</div> : null}
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
