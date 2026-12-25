"use client";

import { Check, Pencil, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ButtonHTMLAttributes, ComponentType, ReactNode } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { SkillRowModel } from "./skill-rows";

type Toggle<Row> = (row: Row, next: boolean) => void;

/** The plugin supplies its row's roll gesture and dialogs; the list owns the button and its position. */
export interface SkillRollProps<Row> {
  row: Row;
  name: string;
  onMark?: Toggle<Row>;
  onPin?: Toggle<Row>;
  children: (gesture: {
    canRoll: boolean;
    hasOptions: boolean;
    buttonProps: ButtonHTMLAttributes<HTMLButtonElement>;
    dialog?: ReactNode;
  }) => ReactNode;
}

export interface SkillRowOptions<Row> {
  marker: string;
  compact: boolean;
  Roll: ComponentType<SkillRollProps<Row>>;
  onMark?: Toggle<Row>;
  onPin?: Toggle<Row>;
  /** Present in edit mode. The roll component is never mounted in this mode. */
  onEdit?: (row: Row) => void;
  markLabel?: (name: string) => string;
  prefix?: (row: Row, name: string) => ReactNode;
  detail?: (row: Row) => ReactNode;
  dataAttributes?: (row: Row) => Record<`data-${string}`, string | boolean | undefined>;
  /** A label for an unnamed row, muted in edit mode. */
  placeholderName?: (row: Row, name: string) => string | undefined;
}

export function SkillRow<Row extends SkillRowModel>({
  row, name: baseName, marker, compact, Roll, onMark, onPin, onEdit, prefix, detail, dataAttributes, placeholderName, markLabel,
}: SkillRowOptions<Row> & { row: Row; name: string }) {
  const t = useTranslations("sheetPlay.skills");
  const attrs = { [`data-${marker}-skill`]: row.id, ...dataAttributes?.(row) };
  const rowClass = cn("relative flex items-center", !onEdit && "gap-1", "border-b border-border/60 break-inside-avoid", compact ? "min-h-12" : "min-h-9");
  const buttonClass = cn("flex min-w-0 flex-1 items-center gap-3 rounded-md px-1 text-left hover:bg-muted/50", compact ? "min-h-11" : "min-h-8");
  const value = <span className={cn("w-10 shrink-0 text-right font-semibold tabular-nums", compact ? "text-xl" : "text-lg")}>{row.value}</span>;
  const placeholder = placeholderName?.(row, baseName);
  const name = placeholder ?? baseName;
  if (onEdit) {
    return (
      <li className={rowClass} {...attrs}>
        {prefix?.(row, name)}
        <button type="button" className={buttonClass} aria-label={t("edit", { name, value: row.value })}
          onClick={() => onEdit(row)} {...{ [`data-${marker}-skill-edit`]: row.id }}>
          {row.marked && <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />}
          <span className={cn("min-w-0 flex-1 truncate", placeholder !== undefined && "text-muted-foreground")}>{name}</span>
          <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          {value}
        </button>
      </li>
    );
  }
  const body = <><span className="min-w-0 flex-1 truncate">{name}</span>{detail?.(row)}{value}</>;
  return (
    <Roll row={row} name={name} onMark={onMark} onPin={onPin}>
      {({ canRoll, hasOptions, buttonProps, dialog }) => (
        <li className={rowClass} {...attrs}>
          {prefix?.(row, name)}
          <button type="button" role="checkbox" aria-checked={row.marked} aria-label={markLabel?.(name) ?? t("mark", { name })}
            disabled={!onMark || !row.canMark} onClick={() => onMark?.(row, !row.marked)}
            className={cn("inline-flex shrink-0 items-center justify-center disabled:opacity-40", compact ? "size-11" : "size-8")}>
            <span className={cn("inline-flex size-5 items-center justify-center rounded border-2", row.marked ? "border-accent bg-accent text-accent-foreground" : "border-muted-foreground/60")}>
              {row.marked && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
            </span>
          </button>
          {canRoll ? (
            <button type="button" className={cn(buttonClass, hasOptions && "touch-manipulation select-none [-webkit-touch-callout:none]")}
              aria-label={t("roll", { name, value: row.value })} {...buttonProps}>{body}</button>
          ) : (
            <div className={cn("flex min-w-0 flex-1 items-center gap-3 px-1", compact ? "min-h-11" : "min-h-8")}>{body}</div>
          )}
          {onPin && (
            <button type="button" aria-pressed={!!row.pinned} aria-label={row.pinned ? t("unpin", { name }) : t("pin", { name })}
              onClick={() => onPin(row, !row.pinned)}
              className={cn("inline-flex shrink-0 items-center justify-center text-muted-foreground hover:text-foreground", compact ? "size-11" : "size-8")}>
              <Star className={cn("size-4", row.pinned && "fill-accent text-accent")} aria-hidden="true" />
            </button>
          )}
          {dialog}
        </li>
      )}
    </Roll>
  );
}
