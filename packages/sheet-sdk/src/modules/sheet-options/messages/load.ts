import type { OptionSummaryWords } from "../domain/values";

/** The generic editors' catalog (`sheetOptions`), loaded with the editor, never on a first load. */
export async function loadSheetOptionsMessages(locale: string): Promise<Record<string, unknown>> {
  return locale === "zh-TW"
    ? (await import("./zh-TW.json")).default
    : (await import("./en.json")).default;
}

/** The summary words (`sheetOptions.summary`) of a loaded catalog. */
export function optionSummaryWords(catalog: Record<string, unknown>): OptionSummaryWords {
  const summary = ((catalog.sheetOptions as Record<string, unknown> | undefined)?.summary ?? {}) as Record<string, unknown>;
  const text = (key: string, fallback: string) => (typeof summary[key] === "string" ? summary[key] as string : fallback);
  return {
    separator: text("separator", ", "),
    on: text("on", "on"),
    off: text("off", "off"),
    rowsOne: text("rowsOne", "{count}"),
    rowsOther: text("rowsOther", "{count}"),
  };
}
