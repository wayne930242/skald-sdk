"use client";

import { IntegerTextInput } from "@skald/sheet-sdk/components/ui/integer-text-input";

type ValueMode = "fixed" | "multiplier";

interface EditableCellProps {
  value: number | string | null | undefined;
  multiplier: number | undefined;
  currency: string;
  position: "prefix" | "suffix";
  onValueChange: (value: number | string) => void;
  onMultiplierChange: (multiplier: number) => void;
  allowMultiplier?: boolean;
  t: (key: string) => string;
}

export function EditableCell({
  value,
  multiplier,
  currency,
  position,
  onValueChange,
  onMultiplierChange,
  allowMultiplier = true,
  t,
}: EditableCellProps) {
  const mode: ValueMode = multiplier !== undefined ? "multiplier" : "fixed";
  const displayValue = mode === "multiplier" ? multiplier : value;

  const handleModeToggle = () => {
    if (mode === "fixed") {
      // Switch to multiplier mode
      const numValue = typeof value === "number" ? value : 1;
      onMultiplierChange(numValue);
    } else {
      // Switch to fixed mode
      const numValue = typeof multiplier === "number" ? multiplier : 0;
      onValueChange(numValue);
    }
  };

  const handleInputChange = (inputValue: string) => {
    const numValue = parseFloat(inputValue);
    if (mode === "multiplier") {
      onMultiplierChange(isNaN(numValue) ? 0 : numValue);
    } else {
      // Try to parse as number, otherwise keep as string (for special values like "5 便士")
      if (!isNaN(numValue)) {
        onValueChange(numValue);
      } else {
        onValueChange(inputValue);
      }
    }
  };

  const formatDisplay = (): string => {
    if (displayValue === undefined || displayValue === null) return "-";
    if (typeof displayValue === "string") return displayValue;
    return displayValue.toLocaleString();
  };

  return (
    <div className="flex items-center justify-end gap-1 whitespace-nowrap">
      {mode === "multiplier" && (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {t("multiplierLabel")}
        </span>
      )}
      {mode === "fixed" && position === "prefix" && (
        <span className="text-xs text-muted-foreground">{currency}</span>
      )}
      <IntegerTextInput
        autoComplete="off"
        value={formatDisplay()}
        onValueChange={handleInputChange}
        className="h-7 w-20 text-xs px-1 text-right whitespace-nowrap"
      />
      {mode === "fixed" && position === "suffix" && (
        <span className="text-xs text-muted-foreground">{currency}</span>
      )}
      {allowMultiplier && (
        <button
          type="button"
          onClick={handleModeToggle}
          className="text-2xs px-1 py-0.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded"
          title={mode === "fixed" ? t("useMultiplier") : t("fixedValue")}
        >
          {mode === "fixed" ? "×" : "$"}
        </button>
      )}
    </div>
  );
}
