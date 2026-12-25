import { characterPicture } from "@skald/dice";
import type { Template, TemplateHeader, WebViewHeader } from "@skald/types/schema";
import { getValueByPath } from "@skald/sheet-sdk/lib/condition-utils";

/** The web header takes precedence over the page template's header. */
export function sheetHeaderOf(template: Pick<Template, "header" | "views">): WebViewHeader | TemplateHeader | undefined {
  return template.views?.web?.header ?? template.header;
}

export function portraitChanges(url: string, headerId?: string) {
  // Old sheets sometimes default the core key to an empty string. Clear both on removal.
  return !url && headerId && headerId !== "portrait" ? { portrait: url, [headerId]: "" } : { portrait: url };
}

export function readPortrait(fieldId: string | undefined, data: Record<string, unknown>): string | null {
  const core = characterPicture(data).src;
  if (core || !fieldId || fieldId === "portrait") return core;
  return characterPicture({ portrait: getValueByPath(data, fieldId) }).src;
}
