// Sheet Options (ADR 0031): reading, checking and writing a Template Version's option slots, and
// the generic editors (`ui/`). Pure and free of Supabase: part of the sheet SDK.
export { readSheetOptions, readSlot, dataTargets, OPTION_ID, MAX_SLOTS, type SheetOptionDataTarget, type SheetOptionsIssue } from "./domain/read";
export {
  DEFAULT_MAX_LIST_ITEMS,
  DEFAULT_MAX_TABLE_ROWS,
  DEFAULT_MAX_TEXT,
  fitsCell,
  fitsField,
  fitsShape,
  fitsSlot,
  isRange,
  MAX_CURRENCY_SYMBOL,
  summarizeOptionValue,
  type OptionSummaryWords,
} from "./domain/values";
export {
  encodeOptionTargets,
  loadSlotEncoders,
  loadSlotPresets,
  readDataPath,
  writeDataPath,
  writeOptionTargets,
} from "./domain/targets";
export {
  OPTIONS_SLOT_INVALID,
  SheetOptionsArtifactValidator,
  validateSheetOptions,
  type SheetOptionsValidationContext,
} from "./application/validate";
export { loadSheetOptionsMessages, optionSummaryWords } from "./messages/load";
