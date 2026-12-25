"use client";

import { useTranslations } from "next-intl";
import { COC7E_CLASSIC_SLUG } from "@skald/types/system";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { DevelopmentEntry } from "./development-entry";
import { useCocInteraction } from "./interaction";
import { useCocPlay } from "./play-context";
import { useCocSheets } from "./play-sheets";

const ACTION = "h-9 rounded-full px-4";

/**
 * The desktop vitals bar's rules actions: 受到傷害 opens the HP sheet, 成長結算 the
 * improvement sheet with the count of ticked skills, once a skill is ticked; 成長 (always) the
 * development phase. Play only, for a viewer who may write.
 */
export function VitalsActions() {
  const t = useTranslations("cocPlay.actions");
  const { editable, model, slug } = useCocPlay();
  const playing = useCocInteraction().mode === "play";
  const sheets = useCocSheets();
  if (!editable || !playing) return null;
  const marked = model.skills.filter((row) => row.marked).length;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2" role="group" aria-label={t("label")} data-coc-vitals-actions>
      <Button type="button" variant="outline" size="sm" className={ACTION} onPointerEnter={() => sheets.preload("hp")} onPointerDown={() => sheets.preload("hp")} onFocus={() => sheets.preload("hp")} onClick={() => sheets.open("hp")}>
        {t("damage")}
      </Button>
      {slug === COC7E_CLASSIC_SLUG && marked > 0 && (
        <Button type="button" variant="outline" size="sm" className={ACTION} onPointerEnter={() => sheets.preload("improvement")} onPointerDown={() => sheets.preload("improvement")} onFocus={() => sheets.preload("improvement")} onClick={() => sheets.open("improvement")} data-coc-improvement-open>
          {t("improvement", { count: marked })}
        </Button>
      )}
      <DevelopmentEntry />
    </div>
  );
}
