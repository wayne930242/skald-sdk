import type { ComponentType } from "react";
import type { SheetOptionEditorProps, SheetOptionsPlugin } from "@skald/sheet-sdk/modules/systems";
import { FATE_PRESET_AXES, type FatePresetAxis } from "../domain/presets";
import { FATE_ENCODERS } from "./encoders";

/** Each axis's form: the catalog pick or 「自訂」 with the axis's own fields, loaded when a slot names it. */
const editor = (axis: FatePresetAxis) => (): Promise<ComponentType<SheetOptionEditorProps>> =>
  import("./editors/axis-editor").then((module) => module.fateAxisEditor(axis));

/**
 * Fate Condensed's sheet options code (ADR 0031, W3), namespace `fate`: the encoders that write
 * the recipe's axes and point numbers into `fateV2.preset`, the axis forms, and the option
 * template adapter (W5). Loaded on demand through `plugins/registry.sheet-options.ts`.
 */
export const fateSheetOptions: SheetOptionsPlugin = {
  encoders: FATE_ENCODERS,
  editors: Object.fromEntries(FATE_PRESET_AXES.map((axis) => [axis, editor(axis)])),
  optionTemplates: {
    "fate-condensed": () => import("./option-template").then((module) => module.fateOptionTemplate),
  },
};
