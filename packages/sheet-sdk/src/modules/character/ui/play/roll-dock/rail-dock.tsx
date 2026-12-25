"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronUp, X } from "lucide-react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import type { RollDockProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-dock";
import { playFrameOf, scrollParentOf, stuckBottom, viewportOf } from "../shell/dock-anchor";
import { MIN_PANEL, type SheetRollDockConfig } from "./dock-config";

/** The wide sheet's dock: a card in the left column, below the sticky vitals. */
export function RailDock({ open, expanded, controls, card, history, onExpand, onClose, hold, config }: RollDockProps & { config: SheetRollDockConfig }) {
  const t = useTranslations("sheetPlay.dock");
  const tPanel = useTranslations("roll.panel");
  const ref = useRef<HTMLDivElement | null>(null);
  const [frame, setFrame] = useState<{ top: number; max: number } | null>(null);
  const reopenRef = useRef<HTMLButtonElement | null>(null);
  const focusReopen = useRef(false);
  const { marker } = config;

  // Below the sticky vitals, and no taller than what is left of the sheet's view under them.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { top } = playFrameOf(element, marker);
    const scroller = scrollParentOf(element);
    const measure = () => {
      const offset = stuckBottom(top) + 12;
      const view = viewportOf(scroller);
      setFrame({ top: offset, max: Math.max(MIN_PANEL, view.bottom - view.top - offset - 16) });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" || !top ? null : new ResizeObserver(measure);
    if (top) observer?.observe(top);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [marker]);

  const showCard = open || expanded;
  // Closing unmounts the focused close button: hand focus to the button that reopens the result.
  useEffect(() => {
    if (showCard || !focusReopen.current) return;
    focusReopen.current = false;
    reopenRef.current?.focus();
  }, [showCard]);
  return (
    <div
      ref={ref}
      data-roll-dock="rail"
      className="sticky space-y-3 overflow-y-auto print:hidden"
      style={frame ? { top: frame.top, maxHeight: frame.max } : undefined}
      {...hold}
    >
      {showCard ? (
        <section data-roll-panel aria-label={tPanel("title")} className="space-y-3 rounded-xl border border-accent/70 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium text-muted-foreground">{t("title")}</h2>
            <Button type="button" variant="ghost" size="icon" onClick={() => {
                focusReopen.current = true;
                onClose();
              }}
              aria-label={tPanel("close")}
              className="-mr-2 -mt-2 size-9 rounded-full">
              <X className="size-4" />
            </Button>
          </div>
          {controls}
          {card}
        </section>
      ) : (
        <Button ref={reopenRef} type="button" variant="outline" onClick={onExpand} aria-label={tPanel("open")} className="h-11 w-full justify-between rounded-xl px-4">
          <span className="text-sm font-semibold">{tPanel("title")}</span>
          <ChevronUp className="size-4" />
        </Button>
      )}
      {history}
    </div>
  );
}
