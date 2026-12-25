"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { PolicySummaryRow } from "@skald/sheet-sdk/components/ui/policy-row";
import type { PolicyValue } from "@skald/sheet-sdk/components/ui/segmented-policy";
import type { SheetOptionPreset, SheetOptionSlot, SheetOptionsPluginLoader } from "@skald/sheet-sdk/modules/systems";
import { summarizeOptionValue, type OptionSummaryWords } from "../domain/values";
import { SheetOptionEditor, SheetOptionPresetPicker } from "./sheet-option-editor";

export interface OptionValuesFormProps {
  /** The prefix of each slot's editor id (`<prefix>-<index>`). */
  idPrefix: string;
  slots: readonly SheetOptionSlot[];
  /** Presets each slot can start from, by slot id. */
  presets: Readonly<Record<string, readonly SheetOptionPreset[]>>;
  words: OptionSummaryWords;
  /** The values set, by slot id. A slot without one is unset: its editor shows the default, read-only. */
  values: Readonly<Record<string, unknown>>;
  /** What an unset slot's row says instead of a value (玩家自選, 不設定). */
  unsetText: string;
  /** An edit of a set slot's value. */
  onValueChange: (slot: SheetOptionSlot, value: unknown) => void;
  /** A preset picked for a set slot. */
  onPresetPick: (slot: SheetOptionSlot, preset: SheetOptionPreset) => void;
  /**
   * The control that sets or clears a slot, around its editor: the table setup's policy column.
   * The editor is read-only while the slot is unset.
   */
  renderControl: (slot: SheetOptionSlot, editor: ReactNode) => ReactNode;
  /** The tag a row carries (a table setup's policy); absent: no tag. */
  policyOf?: (slot: SheetOptionSlot) => PolicyValue;
  /** Whether a row differs from the saved state: a dot before it. */
  isDirty?: (slot: SheetOptionSlot) => boolean;
  /** The element id of a slot's row, for links that jump to it. */
  rowId?: (slot: SheetOptionSlot) => string;
  /** Rows open, by slot id; uncontrolled when absent. */
  open?: ReadonlySet<string>;
  onOpenChange?: (open: ReadonlySet<string>) => void;
  /** The plugins' sheet options code: a slot's System editor (`editor`) loads through it. */
  loadPlugin?: SheetOptionsPluginLoader;
  disabled?: boolean;
}

/**
 * The values of a template's option slots (ADR 0031), one compact row per slot that opens its
 * editor, started from the slot's default or one of its presets. Shared by the table setup (with
 * its policy column) and the option template editor (W5), so both edit a value the same way.
 */
export function OptionValuesForm({
  idPrefix, slots, presets, words, values, unsetText, onValueChange, onPresetPick, renderControl,
  policyOf, isDirty, rowId, open: openProp, onOpenChange, loadPlugin, disabled,
}: OptionValuesFormProps) {
  const presetText = useTranslations("sheetOptions.presets");
  const [openState, setOpenState] = useState<ReadonlySet<string>>(() => new Set());
  const open = openProp ?? openState;
  const setOpen = (next: ReadonlySet<string>) => {
    if (openProp === undefined) setOpenState(next);
    onOpenChange?.(next);
  };

  return (
    <div>
      {slots.map((slot, index) => {
        const id = `${idPrefix}-${index}`;
        const set = Object.hasOwn(values, slot.id);
        const value = set ? values[slot.id] : slot.default;
        const policy = policyOf?.(slot);
        const presetList = presets[slot.id] ?? [];
        const editor = (
          <div className="grid gap-3">
            <SheetOptionPresetPicker
              id={`${id}-preset`}
              presets={presetList}
              disabled={disabled || !set}
              onPick={(preset) => {
                onPresetPick(slot, preset);
                toast.success(presetText("applied", { name: preset.label }));
              }}
            />
            <SheetOptionEditor
              id={id}
              slot={slot}
              value={value}
              loadPlugin={loadPlugin}
              disabled={disabled || !set}
              onChange={(next) => {
                if (set) onValueChange(slot, next);
              }}
            />
          </div>
        );
        return (
          <PolicySummaryRow
            key={slot.id}
            id={rowId?.(slot)}
            label={slot.label}
            hint={slot.hint}
            policy={policy ?? (set ? "default" : "free")}
            showTag={policy !== undefined}
            dirty={isDirty?.(slot) ?? false}
            open={open.has(slot.id)}
            onOpenChange={(next) => {
              const copy = new Set(open);
              if (next) copy.add(slot.id);
              else copy.delete(slot.id);
              setOpen(copy);
            }}
            value={set ? summarizeOptionValue(slot, value, words) : unsetText}
          >
            {renderControl(slot, editor)}
          </PolicySummaryRow>
        );
      })}
    </div>
  );
}
