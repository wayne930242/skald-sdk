"use client";

import { Suspense, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@skald/sheet-sdk/components/ui/tabs";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { useRollDockHost, type RollDockProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-dock";
import { dockTopAttribute, playViewAttribute, rememberTap } from "./dock-anchor";
import { useContainerWide } from "./use-container-wide";
import { useScrolledPast, useStuckBelowMarker } from "./use-scrolled-past";

/** The play view's layout once measured: a left column beside the tabs, or one column (a phone). */
export type PlayLayout = "wide" | "compact";

export interface PlayShellTab {
  id: string;
  label: ReactNode;
  /** The tab's panel; a function receives the layout it renders in. */
  content: ReactNode | ((layout: PlayLayout) => ReactNode);
  /**
   * Loads a lazy tab ahead (on hover or focus of its trigger). A tab with `preload` loads on demand:
   * its panel suspends under a tab skeleton, not the whole view.
   */
  preload?: () => Promise<unknown>;
  /** Only in this layout (a phone's tab for what a wide view's left column shows); every layout by default. */
  layout?: PlayLayout;
  /**
   * Where `layout` hides this tab while it is the chosen one: the tab shown in its place (the first
   * shown tab by default). The choice is kept, so the tab comes back in its own layout.
   */
  standIn?: string;
  /** Classes of the tab's panel. */
  className?: string;
}

/** The frame's measures, each a whole Tailwind class that replaces its default. */
export interface PlayShellSpacing {
  /** Between the view's rows. Default `space-y-3`. */
  rows?: string;
  /** Below the wide view's sticky vitals. Default `pb-2`. */
  wideStickyBottom?: string;
  /** The wide view's columns, the left column first. Default `grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]`. */
  columns?: string;
  /** Between the wide view's columns. Default `gap-6`. */
  columnGap?: string;
}

export interface PlayShellProps {
  /** Names the view's data attributes: `data-<marker>-play-view`, `data-<marker>-dock-top`, … */
  marker: string;
  tabs: readonly PlayShellTab[];
  /** The tab that opens first; the first tab by default. */
  initialTab?: string;
  /** Told the chosen tab whenever the player changes it (a phone's vitals may follow the tab). */
  onTabChange?: (tab: string) => void;
  /** The tab list's accessible name; the shared `sheetPlay.shell.tabsLabel` by default. */
  tabsLabel?: string;
  /**
   * `fill` (default): the tabs share the list's width. `content`: each tab is as wide as its label,
   * and a phone's tabs share the width but scroll sideways when the labels are longer.
   */
  tabStyle?: "fill" | "content";
  /** The vitals: the sticky top on a wide view (`wide`), a card above the tabs on a phone (`card`). */
  vitals: (layout: "wide" | "card") => ReactNode;
  /** A phone's condensed vitals, in the sticky tabs once the vitals card scrolled out of view. */
  compactVitals?: ReactNode;
  /**
   * A phone's vitals as a strip that never leaves: no vitals card, the strip and the tabs in an
   * opaque sticky bar, `condensed` once the bar is stuck. Replaces `compactVitals` and the card.
   */
  phoneStrip?: (condensed: boolean) => ReactNode;
  /** The left column of a wide view (a phone shows its content in the tabs instead). */
  aside?: ReactNode;
  /** Under the vitals, above the tabs (a status that needs attention). */
  notice?: ReactNode;
  /** On top of the view (edit mode's banner, a header). */
  banner?: ReactNode;
  /** Where the roll desk's result docks: the left column (`rail`) when wide, a bottom bar on a phone. */
  dock?: ComponentType<RollDockProps>;
  spacing?: PlayShellSpacing;
  /**
   * What a new tab scrolls back under the sticky top on a wide view: its panels (default), or the
   * whole tabs element, list included.
   */
  wideScrollTarget?: "panels" | "tabs";
}

const TAB_LIST = "h-auto w-full justify-start gap-1 rounded-none border-b border-border bg-transparent p-0";
const TAB_LIST_SCROLL = "flex overflow-x-auto overscroll-x-contain [scrollbar-width:none]";
const TAB_STATE =
  "text-muted-foreground shadow-none data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-0 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full data-[state=active]:after:bg-accent";
const TAB_TRIGGER = `relative h-11 flex-1 rounded-none border-0 bg-transparent px-3 text-base ${TAB_STATE}`;
const TAB_TRIGGER_CONTENT = `relative h-11 flex-none rounded-none border-0 bg-transparent px-4 text-base ${TAB_STATE}`;
const TAB_TRIGGER_PHONE = "min-w-11 flex-[1_0_auto] px-2.5 text-sm";
const stickyWide = (bottom: string) =>
  `sticky top-[var(--sheet-sticky-top,0px)] z-20 -mx-1 bg-background/95 px-1 ${bottom} pt-1 backdrop-blur supports-[backdrop-filter]:bg-background/80`;
const STICKY_COMPACT =
  "sticky top-[var(--sheet-sticky-top,0px)] z-20 -mx-2 bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-background/80";
// Opaque, so no content shows through the tabs under the strip.
const STICKY_STRIP = "sticky top-[var(--sheet-sticky-top,0px)] z-20 -mx-2 space-y-1 bg-background px-2 pt-1";

function TabLoading() {
  return <Skeleton className="h-40 rounded-xl bg-muted/40" aria-hidden="true" />;
}

/** A marker data attribute, rendered as React renders a `true` one (`data-x="true"`). */
const attr = (name: string) => ({ [name]: true });

/** The tab a layout shows: the chosen one, or its stand-in where the layout hides it. */
function shownTab(tabs: readonly PlayShellTab[], chosen: string, layout: PlayLayout): string {
  const visible = tabs.filter((tab) => !tab.layout || tab.layout === layout);
  if (visible.some((tab) => tab.id === chosen)) return chosen;
  return tabs.find((tab) => tab.id === chosen)?.standIn ?? visible[0]?.id ?? "";
}

/**
 * A system's play view layout: the vitals on top, tabs below, a left column from 880 px of
 * container width; the phone's vitals card hands over to a condensed strip in the sticky tabs (or a
 * strip stays on top, `phoneStrip`). It hosts the roll desk's result dock and remembers the row a
 * roll came from, so the dock keeps it in sight. The system supplies the contents as slots.
 */
export function PlayShell(props: PlayShellProps) {
  const { marker, tabs, initialTab, onTabChange, tabsLabel, tabStyle = "fill", vitals, compactVitals, phoneStrip, aside, notice, banner, dock } = props;
  const { spacing = {}, wideScrollTarget = "panels" } = props;
  const t = useTranslations("sheetPlay.shell");
  const [ref, wide] = useContainerWide();
  const [tab, setTab] = useState(() => initialTab ?? tabs[0]?.id ?? "");
  const cardRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<HTMLDivElement | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const panelsRef = useRef<HTMLDivElement | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const showStrip = useScrolledPast(cardRef, wide === false && !phoneStrip);
  const condensed = useStuckBelowMarker(markerRef, wide === false && !!phoneStrip);
  const [dockHost, setDockHost] = useState<HTMLDivElement | null>(null);
  useRollDockHost(dock && dockHost && wide !== null ? { element: dockHost, placement: wide ? "rail" : "bar", Dock: dock } : null);
  // The tapped row is kept for the dock only.
  const remember = dock
    ? (event: { target: EventTarget | null }) => {
        if (ref.current) rememberTap(ref.current, event.target, marker);
      }
    : undefined;
  // A new tab starts at its top: when the page was scrolled past it, bring it back under the bar.
  const changeTab = (value: string) => {
    setTab(value);
    onTabChange?.(value);
    requestAnimationFrame(() => {
      const panels = wide && wideScrollTarget === "tabs" ? tabsRef.current : panelsRef.current;
      const sticky = stickyRef.current;
      if (!panels || !sticky) return;
      const gap = panels.getBoundingClientRect().top - sticky.getBoundingClientRect().bottom;
      if (gap < 0) window.scrollBy({ top: gap - 8 });
    });
  };
  const layout: PlayLayout = wide === true ? "wide" : "compact";
  const shown = shownTab(tabs, tab, layout);
  const visible = tabs.filter((entry) => !entry.layout || entry.layout === layout);
  const dockTop = dock ? attr(dockTopAttribute(marker)) : {};
  const dockHostOf = (placement: "rail" | "bar") =>
    dock ? <div ref={setDockHost} className="contents" {...{ [`data-${marker}-dock-host`]: placement }} /> : null;
  const content = tabStyle === "content";
  const list = (
    <TabsList className={content ? cn(TAB_LIST, !wide && TAB_LIST_SCROLL) : TAB_LIST} aria-label={tabsLabel ?? t("tabsLabel")}>
      {visible.map(({ id, label, preload }) => (
        <TabsTrigger
          key={id}
          value={id}
          className={content ? cn(TAB_TRIGGER_CONTENT, !wide && TAB_TRIGGER_PHONE) : TAB_TRIGGER}
          onPointerEnter={preload && (() => void preload().catch(() => {}))}
          onFocus={preload && (() => void preload().catch(() => {}))}
        >
          {label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
  const panels = (
    <div ref={panelsRef}>
      {visible.map(({ id, content: body, preload, className }) => {
        const node = typeof body === "function" ? body(layout) : body;
        return (
          <TabsContent key={id} value={id} className={className}>
            {preload ? <Suspense fallback={<TabLoading />}>{node}</Suspense> : node}
          </TabsContent>
        );
      })}
    </div>
  );
  return (
    <div
      ref={ref}
      className={`@container shell-wrap ${spacing.rows ?? "space-y-3"} pb-8 pt-2`}
      {...attr(playViewAttribute(marker))}
      data-layout={wide === null ? "pending" : wide ? "wide" : "compact"}
      onPointerDownCapture={remember}
      onFocusCapture={remember}
    >
      {banner}
      {wide === null ? null : wide ? (
        <>
          <div ref={stickyRef} {...dockTop} className={stickyWide(spacing.wideStickyBottom ?? "pb-2")}>
            {vitals("wide")}
          </div>
          {notice}
          <div className={`grid ${spacing.columns ?? "grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]"} items-start ${spacing.columnGap ?? "gap-6"}`}>
            <aside className={dock ? "space-y-3 self-stretch" : "space-y-3"}>
              {aside}
              {dockHostOf("rail")}
            </aside>
            <Tabs ref={tabsRef} value={shown} onValueChange={changeTab} className="gap-3">
              {list}
              {panels}
            </Tabs>
          </div>
        </>
      ) : phoneStrip ? (
        <>
          {notice}
          <Tabs value={shown} onValueChange={changeTab} className="gap-3">
            {/* Out of flow at the bar's place (no gap): scrolling past it means the bar is stuck. */}
            <div ref={markerRef} aria-hidden className="pointer-events-none absolute size-px" />
            <div ref={stickyRef} {...dockTop} className={STICKY_STRIP}>
              {phoneStrip(condensed)}
              {list}
            </div>
            {panels}
            {dockHostOf("bar")}
          </Tabs>
        </>
      ) : (
        <>
          <div ref={cardRef}>{vitals("card")}</div>
          {notice}
          <Tabs value={shown} onValueChange={changeTab} className="gap-3">
            <div ref={stickyRef} {...dockTop} className={STICKY_COMPACT}>
              {showStrip && compactVitals}
              {list}
            </div>
            {panels}
            {dockHostOf("bar")}
          </Tabs>
        </>
      )}
    </div>
  );
}
