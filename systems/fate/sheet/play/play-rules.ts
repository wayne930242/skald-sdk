/**
 * The preset catalog and one locale's preset labels, for the shell's projection (ladder roster,
 * spread hint, sticky stress and conditions). Both are their own JSON chunks, fetched with the
 * view's labels when a Fate sheet opens; the vitals, rolls and milestone surfaces import the same
 * modules, so the bundler fetches each once.
 */
import { createLazyMessages } from "@skald/sheet-sdk/modules/character/ui/play/messages";
import { loadFatePresetCatalog, loadFatePresetLabels, type FatePresetCatalog, type FatePresetLabels } from "../../domain/presets";

export interface FatePlayRules {
  catalog: FatePresetCatalog;
  labels: FatePresetLabels;
}

/** Cached like a message catalog: a failed load stays until a retry. */
export const loadFatePlayRules = createLazyMessages<FatePlayRules>((locale) =>
  Promise.all([loadFatePresetCatalog(), loadFatePresetLabels(locale)]).then(([catalog, labels]) => ({ catalog, labels })));
