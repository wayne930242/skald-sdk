import type { SheetOptionEncoder } from "@skald/sheet-sdk/modules/systems";
import { FATE_CUSTOM_OPTION, fateCustomDefinition, readFateAxisValue } from "../domain/custom";
import { FATE_PRESET_AXES, type FatePresetAxis } from "../domain/presets";

/** The slot ids of the point-buy numbers (`data/fate-condensed/options.json`). */
export const FATE_POINT_SLOTS = ["pointBudget", "pointCap"] as const;
export type FatePointSlot = (typeof FATE_POINT_SLOTS)[number];

/** Every Fate option slot id: the 7 axes, then the point numbers. */
export const FATE_OPTION_SLOTS: readonly (FatePresetAxis | FatePointSlot)[] = [...FATE_PRESET_AXES, ...FATE_POINT_SLOTS];

/**
 * The axis's value as the card keeps it: its catalog option, or `custom` when the definition
 * reads. A custom value the form could not have made writes nothing, so the card keeps the
 * recipe's option rather than an empty `custom`.
 */
function selectionOf(axis: FatePresetAxis, value: unknown): string | undefined {
  const read = readFateAxisValue(axis, value);
  if (!read) return undefined;
  return read.option !== FATE_CUSTOM_OPTION || fateCustomDefinition(axis, read) ? read.option : undefined;
}

function axisEncoders(axis: FatePresetAxis): Record<string, SheetOptionEncoder> {
  return {
    [axis]: { kinds: ["record"], paths: [`fateV2.preset.selection.${axis}`], encode: (value) => selectionOf(axis, value) },
    // Removed (undefined) for a catalog pick, so no stale definition stays beside it.
    [`${axis}-custom`]: {
      kinds: ["record"],
      paths: [`fateV2.preset.custom.${axis}`],
      encode: (value) => {
        const read = readFateAxisValue(axis, value);
        return read && read.option === FATE_CUSTOM_OPTION ? fateCustomDefinition(axis, read) ?? undefined : undefined;
      },
    },
  };
}

/**
 * Fate's encoders (ADR 0031, W3): `fate/<axis>` writes `fateV2.preset.selection[axis]`,
 * `fate/<axis>-custom` the definition in `fateV2.preset.custom[axis]`, and the point numbers go to
 * `fateV2.preset.overrides`, where the recipe dialog keeps them.
 */
export const FATE_ENCODERS: Readonly<Record<string, SheetOptionEncoder>> = {
  ...Object.assign({}, ...FATE_PRESET_AXES.map(axisEncoders)),
  "point-budget": { kinds: ["number"], paths: ["fateV2.preset.overrides.pointBudget"], encode: (value) => value },
  "point-cap": { kinds: ["number"], paths: ["fateV2.preset.overrides.pointCap"], encode: (value) => value },
};
