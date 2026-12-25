import { readLookupCopy } from "@skald/formula";
import type {
  SheetOptionColumn,
  SheetOptionKind,
  SheetOptionRecordField,
  SheetOptionShapes,
  SheetOptionSlot,
} from "@skald/sheet-sdk/modules/systems";

/** The most rows a table takes when its shape names no limit. */
export const DEFAULT_MAX_TABLE_ROWS = 100;
/** The most items a list takes when its shape names no limit. */
export const DEFAULT_MAX_LIST_ITEMS = 100;
/** The longest text a value takes when its shape names no limit. */
export const DEFAULT_MAX_TEXT = 2000;
/** The longest currency symbol. */
export const MAX_CURRENCY_SYMBOL = 8;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

const RANGE = /^(\d{1,6})(?:-(\d{1,6}))?$/;

/** `"5"` or `"5-9"`: whole numbers, low to high. */
export function isRange(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = RANGE.exec(value);
  return match !== null && (match[2] === undefined || Number(match[1]) <= Number(match[2]));
}

/** Whether a cell fits its column. */
export function fitsCell(column: SheetOptionColumn, value: unknown): boolean {
  switch (column.type) {
    case "number":
      return isNumber(value);
    case "text":
      return typeof value === "string" && value.length <= DEFAULT_MAX_TEXT;
    case "numberOrText":
      return isNumber(value) || (typeof value === "string" && value.length <= DEFAULT_MAX_TEXT);
    case "range":
      return isRange(value);
  }
}

/** Whether a value fits a kind's shape. */
export function fitsShape<K extends SheetOptionKind>(kind: K, shape: SheetOptionShapes[K], value: unknown): boolean {
  switch (kind) {
    case "choice":
      return typeof value === "string" && (shape as SheetOptionShapes["choice"]).options.some((option) => option.value === value);
    case "number": {
      const { min, max, integer } = shape as SheetOptionShapes["number"];
      return isNumber(value) && (min === undefined || value >= min) && (max === undefined || value <= max)
        && (!integer || Number.isInteger(value));
    }
    case "toggle":
      return typeof value === "boolean";
    case "text":
      return typeof value === "string" && value.length <= ((shape as SheetOptionShapes["text"]).maxLength ?? DEFAULT_MAX_TEXT);
    case "list": {
      const { item, maxItems } = shape as SheetOptionShapes["list"];
      return Array.isArray(value) && value.length <= (maxItems ?? DEFAULT_MAX_LIST_ITEMS)
        && value.every((entry) => (item === "number" ? isNumber(entry) : typeof entry === "string" && entry.length <= DEFAULT_MAX_TEXT));
    }
    case "table": {
      const { columns, minRows, maxRows } = shape as SheetOptionShapes["table"];
      if (!Array.isArray(value) || value.length < (minRows ?? 1) || value.length > (maxRows ?? DEFAULT_MAX_TABLE_ROWS)) return false;
      const known = new Set(columns.map((column) => column.id));
      return value.every((row) => isRecord(row)
        && Object.keys(row).every((key) => known.has(key))
        && columns.every((column) => (Object.hasOwn(row, column.id) ? fitsCell(column, row[column.id]) : column.optional === true)));
    }
    case "currency":
      return isRecord(value) && Object.keys(value).every((key) => key === "symbol" || key === "position")
        && typeof value.symbol === "string" && value.symbol.trim() !== "" && value.symbol.length <= MAX_CURRENCY_SYMBOL
        && (value.position === "prefix" || value.position === "suffix");
    case "record": {
      const { fields } = shape as SheetOptionShapes["record"];
      const known = new Set(fields.map((field) => field.id));
      return isRecord(value) && Object.keys(value).every((key) => known.has(key))
        && fields.every((field) => (Object.hasOwn(value, field.id) ? fitsField(field, value[field.id]) : field.optional === true));
    }
  }
  return false;
}

export function fitsField(field: SheetOptionRecordField, value: unknown): boolean {
  return fitsShape(field.kind, field.shape as never, value);
}

/** Whether a value is one the slot takes. */
export function fitsSlot(slot: SheetOptionSlot, value: unknown): boolean {
  if (!fitsShape(slot.kind, slot.shape as never, value)) return false;
  // A lookup copy (W2) is also a lookup table: thresholds strictly ascend, as `resolveLookups` reads it.
  return !slot.targets.some((target) => "lookup" in target) || isLookupCopy(slot, value);
}

/** The formula value type a lookup copy slot's `value` column holds; null when it holds none. */
export function lookupCopyValueType(slot: SheetOptionSlot): "number" | "string" | null {
  if (slot.kind !== "table") return null;
  const value = slot.shape.columns.find((column) => column.id === "value");
  return value?.type === "number" ? "number" : value?.type === "text" ? "string" : null;
}

/** Whether a lookup copy slot's value reads as a lookup table; a slot of another shape is publish's to refuse. */
function isLookupCopy(slot: SheetOptionSlot, value: unknown): boolean {
  const valueType = lookupCopyValueType(slot);
  return valueType === null || "entries" in readLookupCopy(value, valueType);
}

/** The words a one-line summary is built with, in the reader's language (from messages). */
export interface OptionSummaryWords {
  readonly separator: string;
  readonly on: string;
  readonly off: string;
  /** `{count}` is replaced with the number of rows. */
  readonly rowsOne: string;
  readonly rowsOther: string;
}

/** A value in one short line, as the setup's summary and the invite page show it. */
export function summarizeOptionValue(
  slot: SheetOptionSlot | SheetOptionRecordField,
  value: unknown,
  words: OptionSummaryWords,
): string {
  switch (slot.kind) {
    case "choice":
      return slot.shape.options.find((option) => option.value === value)?.label ?? String(value);
    case "number":
    case "text":
      return String(value);
    case "toggle":
      return value === true ? words.on : words.off;
    case "list":
      return Array.isArray(value) ? value.map(String).join(words.separator) : "";
    case "table": {
      const count = Array.isArray(value) ? value.length : 0;
      return (count === 1 ? words.rowsOne : words.rowsOther).replace("{count}", String(count));
    }
    case "currency": {
      if (!isRecord(value) || typeof value.symbol !== "string") return "";
      return value.position === "suffix" ? `1${value.symbol}` : `${value.symbol}1`;
    }
    case "record":
      return isRecord(value)
        ? slot.shape.fields.filter((field) => Object.hasOwn(value, field.id))
          .map((field) => summarizeOptionValue(field, value[field.id], words)).filter(Boolean).join(words.separator)
        : "";
  }
  return "";
}
