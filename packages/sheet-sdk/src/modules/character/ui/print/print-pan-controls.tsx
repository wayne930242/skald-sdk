"use client";

import { useLayoutEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";

export const PAPER_VIEWPORT_ID = "skald-print-paper-viewport";

/** The paper stays at its measured print size. Only the paper pans, never the toolbar. */
export function PrintPanControls({ viewport }: { viewport: HTMLDivElement | null }) {
  const t = useTranslations("sheetPrint");
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    if (!viewport) return;
    const measure = () => setOverflow(viewport.scrollWidth > viewport.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewport]);

  if (!viewport || !overflow) return null;
  return (
    <div className="flex basis-full items-center gap-2 text-sm text-muted-foreground">
      <Button type="button" variant="outline" size="icon" aria-label={t("scrollLeft")} aria-controls={viewport.id}
        onClick={() => viewport.scrollBy({ left: -viewport.clientWidth })}>
        <ArrowLeft aria-hidden />
      </Button>
      {t("panPaper")}
      <Button type="button" variant="outline" size="icon" aria-label={t("scrollRight")} aria-controls={viewport.id}
        onClick={() => viewport.scrollBy({ left: viewport.clientWidth })}>
        <ArrowRight aria-hidden />
      </Button>
    </div>
  );
}
