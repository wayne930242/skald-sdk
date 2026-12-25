"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { RotateCw } from "lucide-react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { PageSide } from "./use-page-turn";

export interface TurnButtonProps {
  side: PageSide | null;
  onTurn(): void;
  look: "outline" | "ghost";
  className?: string;
  statusClassName?: string;
}

/** 翻面, with the side that shows. */
export function TurnButton({ side, onTurn, look, className, statusClassName }: TurnButtonProps) {
  const t = useTranslations("notebooks.renderers");
  const status = useId();
  return (
    <>
      <span id={status} aria-live="polite" className={cn("text-xs text-muted-foreground", statusClassName)}>{t(side ?? "front")}</span>
      <Button type="button" variant={look} size={className ? "default" : "sm"} className={className} aria-pressed={side === "back"} aria-describedby={status} onClick={onTurn}>
        <RotateCw aria-hidden />{t("flip")}
      </Button>
    </>
  );
}
