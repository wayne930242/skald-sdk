"use client";

import { useState, type CSSProperties } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { SheetOptionColumn, SheetOptionShapes } from "@skald/sheet-sdk/modules/systems";
import { DEFAULT_MAX_LIST_ITEMS, DEFAULT_MAX_TABLE_ROWS, fitsCell, isRecord } from "../domain/values";
import { CONTROL, type KindEditorProps } from "./scalar-editors";

const ICON_BUTTON = "size-11 shrink-0";

export function ListEditor({ id, value, onChange, disabled, shape }: KindEditorProps<unknown> & { shape: SheetOptionShapes["list"] }) {
  const t = useTranslations("sheetOptions");
  const items = Array.isArray(value) ? (value as readonly (string | number)[]) : [];
  const numeric = shape.item === "number";
  const max = shape.maxItems ?? DEFAULT_MAX_LIST_ITEMS;
  const replace = (index: number, item: string | number) => onChange(items.map((current, at) => (at === index ? item : current)));
  return (
    <div className="grid gap-2">
      <ul className="grid gap-2">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-2">
            <Input
              id={`${id}-${index}`}
              aria-label={t("item", { index: index + 1 })}
              type={numeric ? "number" : "text"}
              inputMode={numeric ? "decimal" : undefined}
              disabled={disabled}
              className={CONTROL}
              value={String(item)}
              onChange={(event) => {
                const text = event.target.value;
                if (!numeric) return replace(index, text);
                const number = Number(text);
                if (text.trim() !== "" && Number.isFinite(number)) replace(index, number);
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={ICON_BUTTON}
              disabled={disabled}
              aria-label={t("removeItem", { index: index + 1 })}
              onClick={() => onChange(items.filter((_, at) => at !== index))}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="min-h-11 w-fit gap-2" disabled={disabled || items.length >= max} onClick={() => onChange([...items, numeric ? 0 : ""])}>
        <Plus className="size-4" aria-hidden />
        {t("addItem")}
      </Button>
    </div>
  );
}

/** A cell as the GM typed it. */
type CellText = Record<string, string>;

function cellText(row: unknown, columns: readonly SheetOptionColumn[]): CellText {
  return Object.fromEntries(columns.map((column) => {
    const cell = isRecord(row) ? row[column.id] : undefined;
    return [column.id, cell === undefined || cell === null ? "" : String(cell)];
  }));
}

const NUMBER = /^-?\d+(?:\.\d+)?$/;

/** A typed cell as the value keeps it: undefined for an empty optional cell, null when it does not fit. */
function parseCell(column: SheetOptionColumn, text: string): string | number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === "" && column.type !== "text") return column.optional ? undefined : null;
  if (trimmed === "" && column.optional) return undefined;
  let cell: string | number = text;
  if (column.type === "number") cell = Number(trimmed);
  else if (column.type === "numberOrText") cell = NUMBER.test(trimmed) ? Number(trimmed) : text;
  else if (column.type === "range") cell = trimmed;
  return fitsCell(column, cell) ? cell : null;
}

/** A new row's cells: a range one past the table's highest band, numbers 0, text empty. */
function newRow(rows: readonly CellText[], columns: readonly SheetOptionColumn[]): CellText {
  const highest = Math.max(-1, ...rows.flatMap((row) => columns.filter((column) => column.type === "range")
    .map((column) => Number((row[column.id] ?? "").split("-").at(-1)))
    .filter(Number.isFinite)));
  return Object.fromEntries(columns.map((column) => {
    if (column.optional) return [column.id, ""];
    if (column.type === "range") return [column.id, String(highest + 1)];
    return [column.id, column.type === "text" ? "" : "0"];
  }));
}

/**
 * The rows as the value keeps them. A cell that does not fit is kept as `null`, which no column
 * takes: the table then does not fit its slot, so the setup holding it cannot save.
 */
function rowsValue(rows: readonly CellText[], columns: readonly SheetOptionColumn[]): Record<string, string | number | null>[] {
  return rows.map((row) => {
    const cells: Record<string, string | number | null> = {};
    for (const column of columns) {
      const cell = parseCell(column, row[column.id] ?? "");
      if (cell !== undefined) cells[column.id] = cell;
    }
    return cells;
  });
}

/** Why a typed cell does not fit, or null when it does. */
function cellProblem(column: SheetOptionColumn, text: string): "range" | "required" | "number" | null {
  if (parseCell(column, text) !== null) return null;
  return column.type === "range" ? "range" : text.trim() === "" ? "required" : "number";
}

/**
 * A lookup table, row by row: on a phone each row is a card of labelled cells, wider screens lay
 * the cells out in columns. A cell that does not fit says why under it, and the table is passed on
 * with that cell empty (null), which the slot refuses; rows add at the end and remove one by one,
 * within the shape's limits.
 */
export function TableEditor({ id, value, onChange, disabled, shape }: KindEditorProps<unknown> & { shape: SheetOptionShapes["table"] }) {
  const t = useTranslations("sheetOptions");
  const { columns } = shape;
  const show = (current: unknown) => (Array.isArray(current) ? current.map((row) => cellText(row, columns)) : []);
  const [rows, setRows] = useState<CellText[]>(() => show(value));
  const [source, setSource] = useState(value);
  if (source !== value) {
    setSource(value);
    // Keep what the GM is typing (an unfit cell included) while it still stands for the value.
    if (JSON.stringify(rowsValue(rows, columns)) !== JSON.stringify(value)) setRows(show(value));
  }
  const edit = (next: CellText[]) => {
    setRows(next);
    onChange(rowsValue(next, columns));
  };
  const min = shape.minRows ?? 1;
  const max = shape.maxRows ?? DEFAULT_MAX_TABLE_ROWS;
  // Wider screens: one column per cell and one for the remove button.
  const columnsStyle = { "--cols": `repeat(${columns.length}, minmax(6rem, 1fr)) auto` } as CSSProperties;
  return (
    <div className="grid gap-2">
      <ol className="grid gap-2">
        {rows.map((row, index) => (
          <li key={index}>
            <div
              role="group"
              aria-label={t("row", { index: index + 1 })}
              className="grid grid-cols-2 gap-2 rounded-md border p-2 md:items-end md:rounded-none md:border-0 md:border-b md:p-0 md:pb-2 md:[grid-template-columns:var(--cols)]"
              style={columnsStyle}
            >
              {columns.map((column) => {
                const cellId = `${id}-${index}-${column.id}`;
                const text = row[column.id] ?? "";
                const problem = cellProblem(column, text);
                const errorId = `${cellId}-error`;
                return (
                  <div key={column.id} className={cn("grid min-w-0 gap-1", column.type === "text" && "col-span-2 md:col-span-1")}>
                    <label htmlFor={cellId} className={cn("text-xs text-muted-foreground", index > 0 && "md:sr-only")}>{column.label}</label>
                    <Input
                      id={cellId}
                      // A band such as 5-9 needs "-", which iOS's decimal keypad lacks.
                      inputMode={column.type === "number" ? "decimal" : column.type === "range" ? "text" : undefined}
                      disabled={disabled}
                      aria-invalid={problem ? true : undefined}
                      aria-describedby={problem ? errorId : undefined}
                      className={CONTROL}
                      value={text}
                      onChange={(event) => edit(rows.map((current, at) => (at === index ? { ...current, [column.id]: event.target.value } : current)))}
                    />
                    {problem ? <p id={errorId} role="alert" className="text-destructive text-xs">{t(`errors.${problem}`)}</p> : null}
                  </div>
                );
              })}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(ICON_BUTTON, "col-span-2 justify-self-end md:col-span-1")}
                disabled={disabled || rows.length <= min}
                aria-label={t("removeRow", { index: index + 1 })}
                onClick={() => edit(rows.filter((_, at) => at !== index))}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" className="min-h-11 w-fit gap-2" disabled={disabled || rows.length >= max} onClick={() => edit([...rows, newRow(rows, columns)])}>
        <Plus className="size-4" aria-hidden />
        {t("addRow")}
      </Button>
    </div>
  );
}
