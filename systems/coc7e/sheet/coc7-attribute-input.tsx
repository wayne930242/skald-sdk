"use client";

import * as React from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";

// ============================================================================
// Types
// ============================================================================

export interface CoC7AttributeInputProps {
  /** 屬性標籤 (如 STR, DEX) */
  label: string;
  /** 主數值 */
  value: number;
  /** 數值變更回調 */
  onChange?: (value: number) => void;
  /** 失焦回調（用於觸發儲存） */
  onBlur?: () => void;
  /** 是否顯示半值 */
  showHalf?: boolean;
  /** 是否顯示五分之一值 */
  showFifth?: boolean;
  /** 是否可編輯 */
  editable?: boolean;
  /** 自訂 className */
  className?: string;
  /** 變體：vertical (垂直堆疊) 或 horizontal (水平排列) */
  variant?: "vertical" | "horizontal";
  /** 尺寸 */
  size?: "sm" | "md" | "lg";
}

// ============================================================================
// Style Maps
// ============================================================================

const sizeStyles = {
  sm: {
    container: "w-full min-w-[3rem]",
    label: "text-3xs px-1 py-0.5",
    mainValue: "text-base py-0.5",
    derivedValue: "text-3xs py-0.5",
  },
  md: {
    container: "w-full min-w-[4rem]",
    label: "text-3xs px-1.5 py-1",
    mainValue: "text-xl py-1",
    derivedValue: "text-3xs py-0.5",
  },
  lg: {
    container: "w-full min-w-[5rem]",
    label: "text-xs px-2 py-1.5",
    mainValue: "text-2xl py-1.5",
    derivedValue: "text-2xs py-1",
  },
};

// ============================================================================
// CoC7AttributeInput Component
// CoC7 專用的屬性輸入組件，顯示主值、半值、五分之一值
// ============================================================================

export function CoC7AttributeInput({
  label,
  value,
  onChange,
  onBlur,
  showHalf = true,
  showFifth = true,
  editable = true,
  className,
  variant = "vertical",
  size = "md",
}: CoC7AttributeInputProps) {
  const [inputValue, setInputValue] = React.useState<string>(
    value ? String(value) : "",
  );

  // 同步外部 value 變更
  React.useEffect(() => {
    setInputValue(value ? String(value) : "");
  }, [value]);

  const numValue = inputValue === "" ? 0 : parseInt(inputValue, 10) || 0;
  const half = Math.floor(numValue / 2);
  const fifth = Math.floor(numValue / 5);
  const styles = sizeStyles[size];

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newInputValue = e.target.value;
    setInputValue(newInputValue);

    if (onChange) {
      if (newInputValue === "") {
        onChange(0);
      } else {
        const newValue = parseInt(newInputValue, 10);
        if (!isNaN(newValue) && newValue >= 0) {
          onChange(newValue);
        }
      }
    }
  };

  if (variant === "horizontal") {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <span className={cn("font-bold text-foreground", styles.label)}>
          {label}
        </span>
        <input
          type="number"
          autoComplete="off"
          min={0}
          value={inputValue}
          onChange={handleChange}
          onBlur={onBlur}
          readOnly={!editable}
          className={cn(
            "w-12 text-center font-bold border-b border-foreground print:border-black bg-transparent outline-none",
            "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
            styles.mainValue,
            !editable && "pointer-events-none",
          )}
        />
        {(showHalf || showFifth) && (
          <div className="flex gap-1 text-muted-foreground">
            {showHalf && <span className={styles.derivedValue}>{half}</span>}
            {showHalf && showFifth && <span>/</span>}
            {showFifth && <span className={styles.derivedValue}>{fifth}</span>}
          </div>
        )}
      </div>
    );
  }

  // Vertical variant (default)
  return (
    <div
      className={cn(
        "border border-foreground text-center",
        styles.container,
        className,
      )}
    >
      {/* 標籤 */}
      <div
        className={cn(
          "border-b border-foreground font-bold bg-muted tracking-wider",
          styles.label,
        )}
      >
        {label}
      </div>

      {/* 主數值 */}
      <input
        type="number"
        autoComplete="off"
        min={0}
        value={inputValue}
        onChange={handleChange}
        onBlur={onBlur}
        readOnly={!editable}
        className={cn(
          "w-full text-center font-bold bg-transparent outline-none",
          "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
          styles.mainValue,
          !editable && "pointer-events-none",
        )}
      />

      {/* 半值/五分之一值 */}
      {(showHalf || showFifth) && (
        <div className="flex border-t border-foreground">
          {showHalf && (
            <div
              className={cn(
                "flex-1 bg-muted/30 text-muted-foreground",
                showFifth && "border-r border-foreground",
                styles.derivedValue,
              )}
            >
              {half}
            </div>
          )}
          {showFifth && (
            <div
              className={cn(
                "flex-1 bg-muted/50 text-muted-foreground",
                styles.derivedValue,
              )}
            >
              {fifth}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
