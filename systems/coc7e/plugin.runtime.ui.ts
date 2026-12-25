import type { SystemPluginRuntimeUi } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useCoC7eSheetAdapter } from "./sheet/coc7e-sheet-adapter";

export const coc7eFamilyPluginRuntimeUi: SystemPluginRuntimeUi = {
  sheetAdapters: { coc7e: { useAdapter: useCoC7eSheetAdapter } },
};
