"use client";

import { Suspense, use, useMemo, type ComponentType } from "react";
import { NextIntlClientProvider, useLocale, useMessages, type AbstractIntlMessages } from "next-intl";
import type { RollDockProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-dock";
import { loadSheetPlayMessages } from "../messages";
import { BarDock } from "./bar-dock";
import type { SheetRollDockConfig } from "./dock-config";
import { RailDock } from "./rail-dock";

export interface SheetRollDockOptions {
  /** The play view's marker: the dock finds its view by `data-<marker>-play-view`. */
  marker: string;
  /**
   * Whether the bar opens its panel for the latest result (a result whose follow-up applies at once,
   * so its undo must show); opens once per result. Called as a hook on every render of the bar.
   */
  autoExpand?: (props: RollDockProps) => boolean;
  /** The collapsed bar's hint for a failure that can still be pushed; a hook. Absent: no hint. */
  usePushHint?: () => string;
  /**
   * The labels the dock renders with: the shared `sheetPlay` catalog by default, or a system's play
   * catalog that includes it (the one its play view already loaded).
   */
  loadMessages?: (locale: string) => Promise<AbstractIntlMessages>;
}

const neverExpand = () => false;

/**
 * A play view's place for the roll desk's result: a card in the left column on a wide sheet
 * (`rail`), a bar at the bottom of a phone's sheet that expands into a non-modal panel (`bar`). The
 * desk renders it through a portal, so it sits in the play view's DOM but under the desk's React
 * context (roll context, follow-ups, interaction mode); the labels come from their own (already
 * loaded) catalog. Create it once per system, at module level: the desk keys hosts by component.
 */
export function createSheetRollDock(options: SheetRollDockOptions): ComponentType<RollDockProps> {
  const config: SheetRollDockConfig = {
    marker: options.marker,
    autoExpand: options.autoExpand ?? neverExpand,
    usePushHint: options.usePushHint,
  };
  const loadMessages = options.loadMessages ?? loadSheetPlayMessages;

  function DockWithLabels(props: RollDockProps) {
    const locale = useLocale();
    const play = use(loadMessages(locale));
    const messages = useMessages();
    const merged = useMemo(() => ({ ...messages, ...play }), [messages, play]);
    return (
      <NextIntlClientProvider locale={locale} messages={merged}>
        {props.placement === "rail" ? <RailDock {...props} config={config} /> : <BarDock {...props} config={config} />}
      </NextIntlClientProvider>
    );
  }

  function SheetRollDock(props: RollDockProps) {
    // The play view registers the dock only after its labels loaded, so this never waits; if it ever
    // did, it must not suspend the desk's host (the whole sheet route).
    return (
      <Suspense fallback={null}>
        <DockWithLabels {...props} />
      </Suspense>
    );
  }
  return SheetRollDock;
}
