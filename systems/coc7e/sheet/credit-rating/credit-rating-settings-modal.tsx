"use client";

import { useState, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@skald/sheet-sdk/components/ui/dialog";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { Label } from "@skald/sheet-sdk/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@skald/sheet-sdk/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skald/sheet-sdk/components/ui/select";
import { EditableCell } from "./editable-credit-cell";
import { Download, Upload } from "lucide-react";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";
import type { CreditRange, CreditCalculationMode, CreditPreset, CreditSettings } from "@skald/system-coc7e/public/types";

interface CreditRatingSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentSettings?: CreditSettings;
  defaultPreset?: CreditPreset;
  onApply: (settings: CreditSettings) => void;
  /**
   * The table's setup locks credit rating for this viewer (locks bind players only):
   * the dialog shows the settings read-only with the table rule, and cannot apply or import.
   */
  readOnly?: boolean;
}

export function CreditRatingSettingsModal({
  open,
  onOpenChange,
  currentSettings,
  defaultPreset,
  onApply,
  readOnly = false,
}: CreditRatingSettingsModalProps) {
  const t = useTranslations("creditSettingsModal");
  const tPreset = useTranslations("creditPreset");

  // Presets of the CoC 7e family System the sheet belongs to
  const presets = useCoc7eFamilyData().creditPresets;

  const resolvedDefaultPreset = useMemo<CreditPreset>(() => {
    if (defaultPreset) return defaultPreset;
    return presets.find((p) => p.id === "1920s_usd") || presets[0];
  }, [defaultPreset, presets]);

  // State
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    currentSettings?.presetId || "custom",
  );
  const [customPreset, setCustomPreset] = useState<CreditPreset | undefined>(
    currentSettings?.customPreset || resolvedDefaultPreset,
  );

  // Get current preset
  const currentPreset = useMemo(() => {
    if (selectedPresetId === "custom" && customPreset) {
      return customPreset;
    }
    return presets.find((p) => p.id === selectedPresetId) || presets[0];
  }, [selectedPresetId, customPreset, presets]);

  // Editable state for custom mode
  const [editableCurrency, setEditableCurrency] = useState(
    currentPreset.currency,
  );
  const [editablePosition, setEditablePosition] = useState<"prefix" | "suffix">(
    currentPreset.currencyPosition,
  );
  const [editableMode, setEditableMode] = useState<CreditCalculationMode>(
    currentPreset.mode || "formula",
  );
  const [editableRanges, setEditableRanges] = useState<CreditRange[]>(
    currentPreset.ranges,
  );

  // Update editable state when preset changes
  const handlePresetChange = useCallback(
    (presetId: string) => {
      setSelectedPresetId(presetId);
      if (presetId !== "custom") {
        const preset = presets.find((p) => p.id === presetId);
        if (preset) {
          setEditableCurrency(preset.currency);
          setEditablePosition(preset.currencyPosition);
          setEditableMode(preset.mode || "formula");
          setEditableRanges([...preset.ranges]);
        }
      }
    },
    [presets],
  );

  // Handle range value change
  const handleRangeChange = useCallback(
    (index: number, field: keyof CreditRange, value: string) => {
      setEditableRanges((prev) => {
        const newRanges = [...prev];
        const numValue = parseFloat(value);

        if (field === "spendingLevel") {
          newRanges[index] = {
            ...newRanges[index],
            spendingLevel: isNaN(numValue) ? value : numValue,
          };
        } else if (field === "cash") {
          newRanges[index] = {
            ...newRanges[index],
            cash: isNaN(numValue) ? value : numValue,
            cashMultiplier: undefined,
          };
        } else if (field === "cashMultiplier") {
          newRanges[index] = {
            ...newRanges[index],
            cashMultiplier: isNaN(numValue) ? undefined : numValue,
            cash: undefined,
          };
        } else if (field === "assets") {
          newRanges[index] = {
            ...newRanges[index],
            assets: isNaN(numValue) ? value : numValue,
            assetsMultiplier: undefined,
          };
        } else if (field === "assetsMultiplier") {
          newRanges[index] = {
            ...newRanges[index],
            assetsMultiplier: isNaN(numValue) ? undefined : numValue,
            assets: undefined,
          };
        } else if (field === "description") {
          newRanges[index] = {
            ...newRanges[index],
            description: value,
          };
        }

        return newRanges;
      });
      // Switch to custom mode when editing
      if (selectedPresetId !== "custom") {
        setSelectedPresetId("custom");
      }
    },
    [selectedPresetId],
  );

  // Handle export
  const handleExport = useCallback(() => {
    const exportData: CreditPreset = {
      id: "custom",
      nameKey: "creditPreset.custom",
      currency: editableCurrency,
      currencyPosition: editablePosition,
      mode: editableMode,
      ranges: editableRanges,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "credit-settings.json";
    a.click();
    URL.revokeObjectURL(url);
  }, [editableCurrency, editablePosition, editableMode, editableRanges]);

  // Handle import
  const handleImport = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const imported = JSON.parse(
            event.target?.result as string,
          ) as CreditPreset;
          setSelectedPresetId("custom");
          setEditableCurrency(imported.currency);
          setEditablePosition(imported.currencyPosition);
          setEditableMode(imported.mode || "formula");
          setEditableRanges(imported.ranges);
          setCustomPreset(imported);
        } catch (error) {
          console.error("Failed to import settings:", error);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }, []);

  // Handle apply
  const handleApply = useCallback(() => {
    const settings: CreditSettings = {
      presetId: selectedPresetId,
    };

    if (selectedPresetId === "custom") {
      settings.customPreset = {
        id: "custom",
        nameKey: "creditPreset.custom",
        currency: editableCurrency,
        currencyPosition: editablePosition,
        mode: editableMode,
        ranges: editableRanges,
      };
    }

    onApply(settings);
    onOpenChange(false);
  }, [
    selectedPresetId,
    editableCurrency,
    editablePosition,
    editableMode,
    editableRanges,
    onApply,
    onOpenChange,
  ]);

  // Reset state when opening
  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (newOpen) {
        // Reset to current settings
        setSelectedPresetId(currentSettings?.presetId || "custom");
        const preset =
          currentSettings?.customPreset ||
          presets.find((p) => p.id === currentSettings?.presetId) ||
          resolvedDefaultPreset;
        setEditableCurrency(preset.currency);
        setEditablePosition(preset.currencyPosition);
        setEditableMode(preset.mode || "formula");
        setEditableRanges([...preset.ranges]);
        setCustomPreset(currentSettings?.customPreset || resolvedDefaultPreset);
      }
      onOpenChange(newOpen);
    },
    [currentSettings, resolvedDefaultPreset, presets, onOpenChange],
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="fit" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("presetLabel")}</DialogDescription>
        </DialogHeader>

        {readOnly && (
          <p role="note" className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm" data-credit-locked="">
            {t("lockedByTable")}
          </p>
        )}

        <fieldset disabled={readOnly} className="min-w-0 space-y-6 py-4">
          {/* Preset Selection */}
          <div className="space-y-2">
            <Label>{t("presetLabel")}</Label>
            <Select value={selectedPresetId} onValueChange={handlePresetChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {presets.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {tPreset(preset.id)}
                  </SelectItem>
                ))}
                <SelectItem value="custom">{tPreset("custom")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Currency Settings */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t("currencyLabel")}</Label>
              <Input
                autoComplete="off"
                value={editableCurrency}
                onChange={(e) => {
                  setEditableCurrency(e.target.value);
                  if (selectedPresetId !== "custom") {
                    setSelectedPresetId("custom");
                  }
                }}
                className="w-24"
              />
            </div>

            <div className="space-y-2">
              <Label>{t("positionLabel")}</Label>
              <RadioGroup
                value={editablePosition}
                onValueChange={(value) => {
                  setEditablePosition(value as "prefix" | "suffix");
                  if (selectedPresetId !== "custom") {
                    setSelectedPresetId("custom");
                  }
                }}
                className="flex gap-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="prefix" id="pos-prefix" />
                  <Label htmlFor="pos-prefix">{t("positionPrefix")}</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="suffix" id="pos-suffix" />
                  <Label htmlFor="pos-suffix">{t("positionSuffix")}</Label>
                </div>
              </RadioGroup>
            </div>
          </div>

          {/* Calculation Mode */}
          <div className="space-y-2">
            <Label>{t("modeLabel")}</Label>
            <RadioGroup
              value={editableMode}
              onValueChange={(value) => {
                setEditableMode(value as CreditCalculationMode);
                if (selectedPresetId !== "custom") {
                  setSelectedPresetId("custom");
                }
              }}
              className="flex gap-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="formula" id="mode-formula" />
                <Label htmlFor="mode-formula">{t("modeFormula")}</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="description" id="mode-description" />
                <Label htmlFor="mode-description">{t("modeDescription")}</Label>
              </div>
            </RadioGroup>
          </div>

          {/* Ranges Table */}
          <div className="space-y-2">
            <Label>{t("rangesLabel")}</Label>
            <div className="border rounded-md overflow-x-auto">
              <table className="w-max min-w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-2 py-2 text-right font-medium w-16 whitespace-nowrap">
                      {t("rangeHeader")}
                    </th>
                    {editableMode === "formula" ? (
                      <>
                        <th className="px-2 py-2 text-right font-medium whitespace-nowrap">
                          {t("spendingHeader")}
                        </th>
                        <th className="px-2 py-2 text-right font-medium whitespace-nowrap">
                          {t("cashHeader")}
                        </th>
                        <th className="px-2 py-2 text-right font-medium whitespace-nowrap">
                          {t("assetsHeader")}
                        </th>
                      </>
                    ) : (
                      <th className="px-2 py-2 text-right font-medium whitespace-nowrap">
                        {t("descriptionHeader")}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {editableRanges.map((range, index) => (
                    <tr key={range.range}>
                      <td className="px-2 py-2 font-medium text-sm text-right whitespace-nowrap">
                        {range.range}
                      </td>
                      {editableMode === "formula" ? (
                        <>
                          <td className="px-2 py-1 text-right whitespace-nowrap">
                            <EditableCell
                              value={range.spendingLevel}
                              multiplier={undefined}
                              currency={editableCurrency}
                              position={editablePosition}
                              onValueChange={(val) =>
                                handleRangeChange(
                                  index,
                                  "spendingLevel",
                                  String(val),
                                )
                              }
                              onMultiplierChange={() => {}}
                              allowMultiplier={false}
                              t={t}
                            />
                          </td>
                          <td className="px-2 py-1 text-right whitespace-nowrap">
                            <EditableCell
                              value={range.cash}
                              multiplier={range.cashMultiplier}
                              currency={editableCurrency}
                              position={editablePosition}
                              onValueChange={(val) =>
                                handleRangeChange(index, "cash", String(val))
                              }
                              onMultiplierChange={(val) =>
                                handleRangeChange(
                                  index,
                                  "cashMultiplier",
                                  String(val),
                                )
                              }
                              allowMultiplier={true}
                              t={t}
                            />
                          </td>
                          <td className="px-2 py-1 text-right whitespace-nowrap">
                            <EditableCell
                              value={range.assets}
                              multiplier={range.assetsMultiplier}
                              currency={editableCurrency}
                              position={editablePosition}
                              onValueChange={(val) =>
                                handleRangeChange(index, "assets", String(val))
                              }
                              onMultiplierChange={(val) =>
                                handleRangeChange(
                                  index,
                                  "assetsMultiplier",
                                  String(val),
                                )
                              }
                              allowMultiplier={true}
                              t={t}
                            />
                          </td>
                        </>
                      ) : (
                        <td className="px-2 py-1 text-right whitespace-nowrap">
                          <Input
                            autoComplete="off"
                            type="text"
                            value={range.description || ""}
                            onChange={(e) =>
                              handleRangeChange(
                                index,
                                "description",
                                e.target.value,
                              )
                            }
                            placeholder={t("descriptionPlaceholder")}
                            className="h-7 text-xs text-right whitespace-nowrap"
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Import/Export */}
          {!readOnly && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleImport}>
                <Upload className="w-4 h-4 mr-2" />
                {t("importJson")}
              </Button>
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="w-4 h-4 mr-2" />
                {t("exportJson")}
              </Button>
            </div>
          )}
        </fieldset>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            {t("cancel")}
          </Button>
          {!readOnly && <Button onClick={handleApply}>{t("apply")}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
