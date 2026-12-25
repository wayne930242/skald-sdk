"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Popover, PopoverContent, PopoverTrigger } from "@skald/sheet-sdk/components/ui/popover";
import { cn } from "@skald/sheet-sdk/lib/utils";

interface StatusChip {
  id: string;
  label: string;
  tone: "risk" | "warn";
  derived?: boolean;
}

interface StatusChipsProps<M extends StatusChip> {
  marker: string;
  markers: readonly M[];
  active: ReadonlySet<string>;
  toggle?: (item: M) => void;
  hint?: string;
}

const CHIP = "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm";

export function StatusChips<M extends StatusChip>({ marker, markers, active, toggle, hint }: StatusChipsProps<M>) {
  const t = useTranslations("sheetPlay.vitals");
  const shown = markers.filter((item) => active.has(item.id));
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" {...{ [`data-${marker}-status`]: true }}>
      <span className="text-xs text-muted-foreground">{t("status")}</span>
      {shown.map((item) => (
        <span key={item.id} className={cn(CHIP, "font-medium", item.tone === "risk"
          ? "border-red-500/60 bg-red-500/15 text-red-700 dark:text-red-300"
          : "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300")}
          {...{ [`data-${marker}-flag`]: item.id }}>
          {item.label}
        </span>
      ))}
      {toggle && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className={cn(CHIP, "touch:min-h-11 border-border hover:bg-muted")} aria-label={t("markTitle")}>
              <Plus className="size-3.5" aria-hidden="true" />
              {t("mark")}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-64 space-y-2" align="start">
            <p className="text-sm font-medium">{t("markTitle")}</p>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            <div className="flex flex-wrap gap-2">
              {markers.filter((item) => !item.derived).map((item) => {
                const on = active.has(item.id);
                return (
                  <button key={item.id} type="button" aria-pressed={on} onClick={() => toggle(item)}
                    className={cn(CHIP, on ? "border-accent bg-accent/15 font-medium" : "border-border hover:bg-muted")}>
                    {item.label}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      )}
      {!toggle && shown.length === 0 && <span className="text-sm text-muted-foreground">{t("noStatus")}</span>}
    </div>
  );
}
