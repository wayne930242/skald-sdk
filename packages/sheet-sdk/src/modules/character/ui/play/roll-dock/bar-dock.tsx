"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { evaluatePostRollActions, findPostRollActions } from "@skald/dice";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { resolveSuccessLevelStyle } from "@skald/sheet-sdk/modules/rolls/ui/dice/dice-result-display";
import type { RollDockProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-dock";
import { cssPixels, playFrameOf, scrollParentOf, scrollSheetBy, stuckBottom, tappedRow, viewportOf } from "../shell/dock-anchor";
import { DOCK_GAP as GAP, MIN_PANEL, type SheetRollDockConfig } from "./dock-config";

type BarDockProps = RollDockProps & { config: SheetRollDockConfig };

/** A system without a push hint shows none. */
function useNoPushHint(): string | null {
  return null;
}

/** The collapsed bar's two lines: the outcome (and what is left to do), then what was rolled. */
function useSummary({ latest, system, hasActions, config }: Pick<BarDockProps, "latest" | "system" | "hasActions" | "config">) {
  const t = useTranslations("sheetPlay.dock");
  const tDice = useTranslations("dice");
  const tResult = useTranslations("roll.panel.result");
  const usePushHint = config.usePushHint ?? useNoPushHint;
  const pushHint = usePushHint();
  if (!latest) return null;
  const dot = t("separator");
  const ruleActions = findPostRollActions(system.dsl?.rollRules, latest.ruleId);
  const evaluation = evaluatePostRollActions(ruleActions, {
    rollKey: latest.rollKey,
    successLevel: latest.successLevel ?? "",
    rolled: latest.total,
    targetValue: latest.targetValue,
    bonusDice: latest.bonusDice,
    pushed: latest.pushed === true,
    wasPushed: latest.wasPushed === true,
    luckSpent: latest.luckSpent ?? 0,
    ...(latest.difficulty && { difficulty: latest.difficulty }),
  });
  // A check may keep its desk open for a later spend, so the bar names only what the player is
  // likely to act on: a failure that can be pushed, or a plugin follow-up (damage to take) on a
  // plain roll, which has no target for the rules' own actions.
  const hint = !hasActions
    ? null
    : evaluation.push?.available
      ? pushHint
      : latest.targetValue === undefined && !latest.improve
        ? t("followUp")
        : null;
  const level = latest.successLevel ? tDice(`successLevel.${latest.successLevel}` as Parameters<typeof tDice>[0]) : null;
  const bonus = latest.bonusDice ?? 0;
  const rolled = [
    latest.targetValue === undefined ? latest.label : `${latest.label} ${latest.targetValue}`,
    latest.difficulty ? tDice(`difficulty.${latest.difficulty}`) : null,
    bonus > 0 ? tResult("bonus", { count: bonus }) : bonus < 0 ? tResult("penalty", { count: -bonus }) : null,
  ].filter(Boolean).join(dot);
  return {
    outcome: [level, hint].filter(Boolean).join(dot),
    rolled,
    levelClass: latest.successLevel ? resolveSuccessLevelStyle(latest.successLevel).text : undefined,
  };
}

/** The phone's dock: a bar at the bottom of the sheet that expands into a non-modal panel, or a pill. */
export function BarDock(props: BarDockProps) {
  const { latest, open, expanded, controls, card, history, surface, onExpand, onCollapse, onClose, hold, config } = props;
  const t = useTranslations("sheetPlay.dock");
  const tPanel = useTranslations("roll.panel");
  const summary = useSummary(props);
  const ref = useRef<HTMLDivElement | null>(null);
  const focusNext = useRef<"expand" | "collapse" | null>(null);
  const expandRef = useRef<HTMLButtonElement | null>(null);
  const collapseRef = useRef<HTMLButtonElement | null>(null);
  const [maxPanel, setMaxPanel] = useState<number | null>(null);
  const showPanel = expanded;
  const showBar = !expanded && open && !!latest;
  const { marker } = config;

  // The tapped row stays in sight: above the collapsed bar, or right under the sticky tabs with
  // the expanded panel below it. Runs for each new result and when the panel opens.
  const clear = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const { root, top } = playFrameOf(element, marker);
    const scroller = scrollParentOf(element);
    const view = viewportOf(scroller);
    const ceiling = view.top + stuckBottom(top) + GAP;
    const floor = view.bottom - cssPixels(element, "bottom");
    const row = root ? tappedRow(root) : null;
    const rowBox = row?.getBoundingClientRect();
    if (expanded) {
      const rowHeight = rowBox ? rowBox.height + GAP : 0;
      setMaxPanel(Math.max(MIN_PANEL, floor - ceiling - rowHeight - GAP));
      if (rowBox) scrollSheetBy(scroller, rowBox.top - ceiling);
    } else if (rowBox) {
      const barTop = element.getBoundingClientRect().top;
      if (rowBox.bottom > barTop - GAP) scrollSheetBy(scroller, rowBox.bottom - (barTop - GAP));
    }
  }, [expanded, marker]);

  const latestId = latest?.id;
  useLayoutEffect(() => {
    if (!showPanel && !showBar) return;
    clear();
    // The phone's sticky tabs grow a vitals strip once the card scrolls past: measure again.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(clear);
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [clear, showPanel, showBar, latestId]);

  useEffect(() => {
    const target = focusNext.current === "collapse" ? collapseRef.current : focusNext.current === "expand" ? expandRef.current : null;
    focusNext.current = null;
    target?.focus();
  }, [expanded, open]);

  // A result whose follow-up applies at once opens the panel, so the player sees it and its undo,
  // not a bar that hides them. Once per result.
  const expandedFor = useRef<string | null>(null);
  const useAutoExpand = config.autoExpand;
  const wantsPanel = useAutoExpand(props);
  useEffect(() => {
    if (!wantsPanel || !latestId || expandedFor.current === latestId) return;
    expandedFor.current = latestId;
    if (!expanded) onExpand();
  }, [wantsPanel, latestId, expanded, onExpand]);

  // Closing unmounts the focused close button: hand focus to the pill that reopens the result.
  const close = () => {
    focusNext.current = "expand";
    onClose();
  };

  const position = cn(
    "sticky z-30 print:hidden",
    // At the table the open chat drawer covers the workspace's right edge; the page sets how far to keep off it.
    surface === "page" ? "bottom-3 max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom))]" : "bottom-3 mr-[var(--roll-dock-right,0px)]",
  );

  if (!showPanel && !showBar) {
    if (!latest && !controls) return null;
    // Closed: a small pill reopens the last result and the recent rolls.
    return (
      <div ref={ref} data-roll-dock="bar" className={cn(position, "pointer-events-none flex justify-end")}>
        <Button
          ref={expandRef}
          type="button"
          variant="outline"
          onClick={() => {
            focusNext.current = "collapse";
            onExpand();
          }}
          aria-label={tPanel("open")}
          className="pointer-events-auto h-11 gap-2 rounded-full bg-card px-4 shadow-lg"
        >
          <span className="text-sm font-semibold">{tPanel("title")}</span>
          <ChevronUp className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div ref={ref} data-roll-dock="bar" className={position} {...hold}>
      <section
        data-roll-panel
        aria-label={tPanel("title")}
        className={cn("rounded-2xl border bg-card shadow-lg", showPanel && "rounded-b-xl")}
      >
        {showPanel ? (
          <>
            <div className="flex items-center gap-1 py-1 pl-4 pr-1">
              <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">{t("title")}</h2>
              <Button
                ref={collapseRef}
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  focusNext.current = "expand";
                  onCollapse();
                }}
                aria-label={t("collapse")}
                aria-expanded
                className="size-11 rounded-full"
              >
                <ChevronDown className="size-5" />
              </Button>
              <CloseButton label={tPanel("close")} onClose={close} />
            </div>
            <div className="space-y-3 overflow-y-auto px-4 pb-4" style={maxPanel ? { maxHeight: maxPanel } : undefined}>
              {controls}
              {card}
              {history}
            </div>
          </>
        ) : (
          summary && (
            <div className="flex items-center gap-1 py-1 pl-1 pr-1">
              <button
                ref={expandRef}
                type="button"
                onClick={() => {
                  focusNext.current = "collapse";
                  onExpand();
                }}
                aria-expanded={false}
                title={t("expand")}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left hover:bg-muted/50"
              >
                <span className="text-3xl font-bold leading-none tabular-nums" data-roll-total>{latest!.total}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm font-semibold", summary.levelClass)}>{summary.outcome}</span>
                  <span className="block truncate text-xs text-muted-foreground">{summary.rolled}</span>
                </span>
                <ChevronUp className="size-5 shrink-0" aria-hidden="true" />
              </button>
              <CloseButton label={tPanel("close")} onClose={close} />
            </div>
          )
        )}
      </section>
    </div>
  );
}

function CloseButton({ label, onClose }: { label: string; onClose: () => void }): ReactNode {
  return (
    <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label={label} className="size-11 rounded-full">
      <X className="size-5" />
    </Button>
  );
}
