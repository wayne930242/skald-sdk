"use client";

import { useTranslations } from "next-intl";
import { COC7E_CLASSIC_SLUG } from "@skald/types/system";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { useCocInteraction } from "./interaction";
import { hostEditionParts } from "./host-edition";
import { useCocPlay } from "./play-context";
import { useCocSheets } from "./play-sheets";

/**
 * 成長: the development phase between chapters, always there in play for a viewer who may write.
 * Classic keeps to the improvement rolls; a host edition may bring its own sheet. The ticked count shows as a badge.
 */
export function DevelopmentEntry({ className }: { className?: string }) {
  const t = useTranslations("cocPlay.actions");
  const { editable, model, slug } = useCocPlay();
  const playing = useCocInteraction().mode === "play";
  const sheets = useCocSheets();
  if (!editable || !playing) return null;
  const kind = slug === COC7E_CLASSIC_SLUG || !hostEditionParts ? "improvement" : "development";
  const marked = model.skills.filter((row) => row.marked).length;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn("h-9 gap-1.5 rounded-full px-4", className)}
      onPointerEnter={() => sheets.preload(kind)}
      onPointerDown={() => sheets.preload(kind)}
      onFocus={() => sheets.preload(kind)}
      onClick={() => sheets.open(kind)}
      aria-haspopup="dialog"
      aria-label={marked > 0 ? t("developmentMarked", { count: marked }) : t("development")}
      data-coc-development-open
    >
      {t("development")}
      {marked > 0 && (
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground tabular-nums" aria-hidden="true">
          {marked}
        </span>
      )}
    </Button>
  );
}
