import type { TableSetupApplyResult, TableSetupBlock, TableSetupChange, TableSetupCharacterData, TableSetupCharacterRules } from "@skald/sheet-sdk/modules/systems";
import { FATE_CUSTOM_OPTION, fateCustomDefinition, sameFateOption } from "../domain/custom";
import { FATE_PRESET_AXES, fateAxisOptions, loadFatePresetCatalog, type FatePresetAxis, type FatePresetCatalog } from "../domain/presets";
import { applyFatePresetDraft, previewFatePresetDraft, type FatePresetDraft } from "../sheet/presets/preset-actions";
import { projectFateSheet } from "../sheet/presets/sheet-state";
import { fateTableSetupItemKey, fateTableSetupItemScope, fateTableSetupOptionKey } from "../table-setup/config";
import type { FateSetupItems } from "./setup";

/**
 * D5 for the recipe in the template's option slots (ADR 0016, ADR 0031 W3): each ongoing axis the
 * card plays differently is offered on its own and goes through the recipe dialog's preview, so
 * an axis that would strand marked stress or injuries is reported, never forced. A custom axis
 * brings its whole definition. The point numbers only shape a new card and are not offered.
 */
export function fateOptionsRules(catalog: FatePresetCatalog): TableSetupCharacterRules<FateSetupItems> {
  return {
    apply(items, data, itemIds): TableSetupApplyResult {
      const sheet = projectFateSheet(data, catalog);
      const current = sheet.rules.selection;
      const asked = itemIds ? new Set(itemIds) : null;
      const blocked: TableSetupBlock[] = [];
      const ready: { axis: FatePresetAxis; option: string; definition?: unknown }[] = [];
      for (const axis of FATE_PRESET_AXES) {
        const item = items.axes[axis];
        if (!item || fateTableSetupItemScope(axis) !== "ongoing" || (asked && !asked.has(axis))) continue;
        const { option } = item.value;
        const definition = option === FATE_CUSTOM_OPTION ? fateCustomDefinition(axis, item.value) : undefined;
        if (definition === null || (option !== FATE_CUSTOM_OPTION && !fateAxisOptions(catalog, axis).some((entry) => entry.id === option))) continue;
        if (option === current[axis] && (definition === undefined || sameFateOption(sheet.rules[axis], definition))) continue;
        const draft: FatePresetDraft = {
          selection: { ...current, [axis]: option },
          overrides: {},
          ...(definition ? { custom: { [axis]: definition } } : {}),
        };
        const preview = previewFatePresetDraft(data, catalog, draft);
        if (preview.allowed) {
          ready.push({ axis, option, ...(definition ? { definition } : {}) });
          continue;
        }
        const reason = preview.occupiedStress ? "stress" : preview.occupiedInjuries ? "injuries" : !preview.guard.ok ? "harm" : "preset";
        blocked.push({ itemId: axis, labelKey: fateTableSetupItemKey(axis), reasonKey: `fateTableSetup.blocked.${reason}` });
      }
      if (ready.length === 0) return { data, changes: [], blocked };
      const draft: FatePresetDraft = {
        selection: { ...current, ...Object.fromEntries(ready.map(({ axis, option }) => [axis, option])) },
        overrides: {},
        custom: Object.fromEntries(ready.flatMap(({ axis, definition }) => (definition ? [[axis, definition]] : []))),
      };
      const next = applyFatePresetDraft(data, catalog, current, draft, true);
      if (next === data) {
        // Each item alone passes but together they would strand harm: apply none, say so.
        return {
          data,
          changes: [],
          blocked: [...blocked, ...ready.map(({ axis }) => ({ itemId: axis, labelKey: fateTableSetupItemKey(axis), reasonKey: "fateTableSetup.blocked.harm" }))],
        };
      }
      const changes: TableSetupChange[] = ready.map(({ axis, option }) => ({
        itemId: axis,
        labelKey: fateTableSetupItemKey(axis),
        fromLabelKey: fateTableSetupOptionKey(axis, current[axis]),
        toLabelKey: fateTableSetupOptionKey(axis, option),
        policy: items.axes[axis]!.policy,
      }));
      return { data: next as TableSetupCharacterData, changes, blocked };
    },
  };
}

export async function loadFateOptionsRules(): Promise<TableSetupCharacterRules<FateSetupItems>> {
  return fateOptionsRules(await loadFatePresetCatalog());
}
