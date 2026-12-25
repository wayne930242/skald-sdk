"use client";

import { useTranslations } from "next-intl";
import type { RollDockProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-dock";
import { useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { createSheetRollDock } from "@skald/sheet-sdk/modules/character/ui/play/roll-dock/sheet-roll-dock";
import { carriedSanChecks } from "../../roll-follow-ups/san-seed";
import { loadCocPlayMessages } from "./play-messages";

/**
 * A SAN check's loss is applied by its follow-up at once: open the panel so the player
 * sees the loss and its undo, not a bar that hides them. A newer roll that carries a SAN check
 * whose loss still waits opens it too.
 */
function useSanAutoExpand({ latest, open, hasActions }: RollDockProps): boolean {
  const carriesSan = useRollPanelStore((desk) => !!latest && carriedSanChecks(desk, latest.id, null).length > 0);
  return open && hasActions && ((latest?.rollKey === "san" && !latest.followsId) || carriesSan);
}

/** Every CoC check keeps its desk open (Luck may still raise it): a failure offers push or Luck. */
function usePushOrLuckHint(): string {
  return useTranslations("cocPlay.dock")("pushOrLuck");
}

/**
 * The CoC play view's place for the roll desk's result: the shared
 * sheet dock with the SAN check's auto-expand, labelled from the play catalog it already loaded.
 */
export const CocRollDock = createSheetRollDock({
  marker: "coc",
  autoExpand: useSanAutoExpand,
  usePushHint: usePushOrLuckHint,
  loadMessages: loadCocPlayMessages,
});
