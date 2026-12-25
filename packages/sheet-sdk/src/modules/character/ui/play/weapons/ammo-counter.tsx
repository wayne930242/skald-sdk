"use client";

import { Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { AmmoState } from "./ammo";

interface AmmoCounterProps {
  marker: string;
  name: string;
  ammo: AmmoState;
  controls?: {
    spend: () => void;
    reload: () => void;
    setRounds: (current: number) => void;
    /** The caller can also invalidate undo before another action starts. */
    undo: number | null;
    setUndo: (previous: number | null) => void;
  };
}

const PIPS_UP_TO = 12;

function AmmoPips({ current, max }: AmmoState) {
  return (
    <span className="flex flex-wrap gap-1" aria-hidden="true">
      {Array.from({ length: max }, (_, index) => (
        <span key={index} className={cn("h-6 w-3 rounded-sm border-2", index < current ? "border-accent bg-accent" : "border-accent/70")} />
      ))}
    </span>
  );
}

export function AmmoCounter({ marker, name, ammo, controls }: AmmoCounterProps) {
  const t = useTranslations("sheetPlay.weapons");
  const { current, max } = ammo;
  const previous = controls?.undo;
  return (
    <div className="flex flex-wrap items-center gap-3" {...{ [`data-${marker}-ammo`]: true }}>
      <span className="text-sm text-muted-foreground">{t("ammo")}</span>
      {max <= PIPS_UP_TO && <AmmoPips {...ammo} />}
      <span role="status" className="text-lg font-medium tabular-nums">
        <span aria-hidden="true">{t("ammoCount", { current, max })}</span>
        <span className="sr-only">{t("ammoState", { weapon: name, current, max })}</span>
      </span>
      {controls && (
        <span className="ml-auto flex items-center gap-2">
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-40"
            aria-label={t("spend", { weapon: name })}
            disabled={current === 0}
            onClick={() => {
              controls.setUndo(null);
              controls.spend();
            }}
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
          {previous != null && current === max ? (
            <button
              type="button"
              className="min-h-11 rounded-full border border-border px-5 font-medium hover:bg-muted"
              aria-label={t("undoReload")}
              onClick={() => {
                controls.setRounds(previous);
                controls.setUndo(null);
              }}
            >
              {t("undo")}
            </button>
          ) : (
            <button
              type="button"
              className={cn(
                "min-h-11 rounded-full border px-5 font-medium hover:bg-muted disabled:opacity-40",
                current === 0 ? "border-accent text-accent" : "border-border",
              )}
              aria-label={t("reloadWeapon", { weapon: name })}
              disabled={current === max}
              onClick={() => {
                controls.setUndo(current);
                controls.reload();
              }}
            >
              {t("reload")}
            </button>
          )}
        </span>
      )}
    </div>
  );
}
