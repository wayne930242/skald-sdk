import type { ComponentType } from "react";
import type { AbstractIntlMessages } from "next-intl";
import type { SelectOption } from "@skald/types/schema";
import type { SystemGameData } from "@skald/types/system";
import type { StoryEntrySuggestions } from "@skald/sheet-sdk/modules/systems/ui/sheet-story-entry-port";

type SheetProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** A host edition's own labels, laid over the shared catalogs (`cocPlay.*`, `cocSheets.*`). */
export type HostEditionMessages = Record<"play" | "sheets", AbstractIntlMessages>;

/** The parts of the play view only a host edition has, each loaded on first use. */
export interface HostEditionParts {
  messages: (locale: "zh-TW" | "en") => Promise<HostEditionMessages>;
  /** A sheet in place of the improvement one, and its labels (`cocSheets.development.*`). */
  development: {
    load: () => Promise<unknown>;
    Sheet: ComponentType<SheetProps>;
    messages: (locale: "zh-TW" | "en") => Promise<AbstractIntlMessages>;
  };
  /** More buttons beside the SAN note, in play. */
  SanActions: ComponentType;
  /** More identity fields, shown on the investigator tab once filled. `text` names a stored id. */
  identityFields: readonly { id: string; text?: (value: string, gameData: SystemGameData, resolveI18n: (text: string) => string) => string }[];
  /** More option lists for the sheet's select fields, by option module. */
  optionSources: (gameData: SystemGameData) => Record<string, SelectOption[]>;
  /** More derived fields: those the investigator tab shows, and all that can be overridden. */
  sanityFields: { shown: readonly string[]; editable: readonly string[] };
  /** More labels for the editors (`cocPlay.editor.*`). */
  editorMessages: (locale: "zh-TW" | "en") => Promise<AbstractIntlMessages>;
  /** Suggestions inside the guided backstory editor. */
  StorySuggestions: StoryEntrySuggestions;
  /** A control under a backstory entry. */
  BackstoryPicker: ComponentType<{ fieldId: string }>;
}
