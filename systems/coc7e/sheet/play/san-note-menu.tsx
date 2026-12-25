"use client";

import type { ReactNode } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useTranslations } from "next-intl";
import { useCocInteraction } from "./interaction";
import { useCocPlay } from "./play-context";
import { useCocSheets } from "./play-sheets";
import { sanLossScope } from "../../domain/play/edition-rules";
import { hostEditionParts } from "./host-edition";

interface SanNoteProps { loss: number; label: string; children: ReactNode }

export function SanNoteMenu(props: SanNoteProps) {
  const t = useTranslations("cocPlay.vitals");
  const { editable } = useCocPlay();
  const playing = useCocInteraction().mode === "play";
  const sheets = useCocSheets();
  return <><SanResetAction {...props} />
    {editable && playing && <Button type="button" variant="ghost" size="sm" className="min-h-11" aria-haspopup="dialog"
      onClick={() => sheets.open("sanRecord")}>{t("recordLoss")}</Button>}
    {hostEditionParts && <hostEditionParts.SanActions />}</>;
}

/**
 * The SAN note as the way to the counter reset: a tap opens the
 * reset's confirm, which is itself the question, so no menu sits in between. Play only,
 * for a viewer who may write, while there is a loss to reset; otherwise the note is text.
 */
function SanResetAction({ loss, label, children }: SanNoteProps) {
  const t = useTranslations("cocPlay.vitals.sanReset");
  const separator = useTranslations("cocPlay.separator");
  const { slug, editable } = useCocPlay();
  const playing = useCocInteraction().mode === "play";
  const sheets = useCocSheets();
  if (!editable || !playing || loss === 0) return <>{children}</>;
  const scope = sanLossScope(slug);
  const preload = () => sheets.preload("sanReset");
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center rounded-md px-1 text-left hover:bg-muted/60"
      aria-label={`${label}${separator("dot")}${t(`reset.${scope}`)}`}
      aria-haspopup="dialog"
      onPointerEnter={preload}
      onPointerDown={preload}
      onFocus={preload}
      onClick={() => sheets.open("sanReset")}
      data-coc-san-note-menu
      data-coc-san-reset-open
    >
      {children}
    </button>
  );
}
