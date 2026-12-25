"use client";

import * as React from "react";
import { Settings } from "lucide-react";
import type { CocAssetsInfoField } from "@skald/types/schema";
import {
  useSchema,
  useFieldValue,
  useFieldSetter,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { TableCreditRatingSettingsModal } from "@skald/system-coc7e/sheet/credit-rating/table-credit-rating-settings-modal";
import type { CreditSettings, CreditPreset } from "@skald/system-coc7e/public/types";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { LABEL_VALUE_GRID_WEB } from "@skald/sheet-sdk/modules/character/ui/renderer/primitives/field-grids";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { buildCreditPresetFromEra } from "@skald/system-coc7e/public/helpers";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";

/** Assets info field data structure */
export interface AssetsInfoData {
  hasFormula: boolean;
  spendingLevel: number | string | null;
  cash: number | string | null;
  assets: number | string | null;
  description: string;
  currency?: string;
  currencyPosition?: "prefix" | "suffix";
}

export function CocAssetsInfoFieldRenderer({
  field,
}: FieldRendererProps<CocAssetsInfoField>) {
  const { resolveI18n } = useSchemaI18n();
  const data = useFieldValue<AssetsInfoData>(field.id);
  const setValue = useFieldSetter();
  const {
    editable,
    setupMode,
    handlers,
    data: fullData,
    setData,
    viewMode,
  } = useSchema();

  // Credit settings modal state
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const creditSettings =
    (fullData.creditSettings as CreditSettings) || undefined;
  const era = (fullData.era as string) || "1920s";
  const familySlug = useCoc7eFamilyData().slug;
  const defaultPresetFromEra = React.useMemo<CreditPreset>(() => {
    const preset = buildCreditPresetFromEra(era, familySlug);
    return {
      ...preset,
      ranges: preset.ranges.map((range) => ({
        ...range,
        description: resolveI18n(`{{i18n:creditRating.description.${range.range}}}`),
      })),
    };
  }, [era, familySlug, resolveI18n]);

  const handleCalculate = React.useCallback(() => {
    if (handlers?.calculateAssets && setData) {
      handlers.calculateAssets(fullData, setData);
    }
  }, [handlers, fullData, setData]);

  const handleApplyCreditSettings = React.useCallback(
    (settings: CreditSettings) => {
      if (setData) {
        setData((prev) => ({
          ...prev,
          creditSettings: settings,
        }));
        // Recalculate assets with new settings
        setTimeout(() => {
          if (handlers?.calculateAssets && setData) {
            handlers.calculateAssets(
              { ...fullData, creditSettings: settings },
              setData,
            );
          }
        }, 0);
      }
    },
    [setData, handlers, fullData],
  );

  const hasFormula = data?.hasFormula ?? true;
  const spendingLabel = resolveI18n(
    field.spendingLabel || "{{i18n:sheet.assetsInfo.spending}}",
  );
  const cashLabel = resolveI18n(
    field.cashLabel || "{{i18n:sheet.assetsInfo.cash}}",
  );
  const assetsLabel = resolveI18n(
    field.assetsLabel || "{{i18n:sheet.assetsInfo.assets}}",
  );
  const noFormulaPlaceholder = resolveI18n(
    field.noFormulaPlaceholder || "{{i18n:sheet.assetsInfo.placeholder}}",
  );

  // Get currency formatting from data or defaults
  const currency = data?.currency || "$";
  const currencyPosition = data?.currencyPosition || "prefix";

  const handleValueChange = (
    key: "spendingLevel" | "cash" | "assets",
    value: number,
  ) => {
    setValue(field.id, {
      ...data,
      [key]: value,
    });
  };

  const formatValue = (val: number | string | null | undefined): string => {
    if (val === null || val === undefined) return noFormulaPlaceholder;
    if (typeof val === "string") return val;
    const formatted = val.toLocaleString();
    return currencyPosition === "prefix"
      ? `${currency}${formatted}`
      : `${formatted}${currency}`;
  };

  const isNumeric = (val: unknown): val is number => typeof val === "number";

  const renderField = (
    label: string,
    value: number | string | null | undefined,
    key: "spendingLevel" | "cash" | "assets",
  ) => (
    <div
      className={
        viewMode === "web"
          ? cn("grid items-center gap-2 text-sm", LABEL_VALUE_GRID_WEB)
          : "flex items-center justify-between text-3xs"
      }
    >
      <span className="text-muted-foreground font-medium min-w-0 truncate">{label}</span>
      {isNumeric(value) && editable && hasFormula ? (
        <input
          type="number"
          autoComplete="off"
          className={
            viewMode === "web"
              ? "w-full min-w-0 text-right border-b border-border bg-transparent focus:outline-none focus:border-primary font-mono text-base"
              : "w-16 text-right border-b border-border bg-transparent focus:outline-none focus:border-primary font-mono"
          }
          value={value}
          onChange={(e) =>
            handleValueChange(key, parseFloat(e.target.value) || 0)
          }
        />
      ) : (
        <span
          className={
            viewMode === "web"
              ? "font-mono text-base justify-self-end min-w-0"
              : "font-mono"
          }
        >
          {formatValue(value)}
        </span>
      )}
    </div>
  );

  return (
    <div className="relative">
      {hasFormula && (
        <div className={viewMode === "web" ? "space-y-2" : "space-y-1"}>
          {renderField(spendingLabel, data?.spendingLevel, "spendingLevel")}
          {renderField(cashLabel, data?.cash, "cash")}
          {renderField(assetsLabel, data?.assets, "assets")}
        </div>
      )}
      {!hasFormula && data?.description && (
        <div
          className={
            viewMode === "web"
              ? "text-sm whitespace-pre-wrap text-muted-foreground leading-relaxed"
              : "text-3xs whitespace-pre-wrap text-muted-foreground"
          }
        >
          {data.description}
        </div>
      )}

      {setupMode && (
        <div className="mt-2 flex flex-wrap items-center gap-2 print:hidden">
          <Button type="button" size="sm" variant="outline" onClick={handleCalculate}>
            {resolveI18n("{{i18n:field.calculateAssets}}")}
          </Button>
          <Button type="button" size="icon-sm" variant="outline" aria-label={resolveI18n("{{i18n:creditSettingsModal.title}}")} onClick={() => setIsSettingsOpen(true)}>
            <Settings aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* Credit Settings Modal */}
      <TableCreditRatingSettingsModal
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        currentSettings={creditSettings}
        defaultPreset={defaultPresetFromEra}
        onApply={handleApplyCreditSettings}
      />
    </div>
  );
}
