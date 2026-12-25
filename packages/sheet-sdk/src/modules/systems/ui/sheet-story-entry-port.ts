import type { ComponentType } from "react";
import { defineHostPort } from "./host-ports";

/** A System's own suggestions for one backstory field, shown inside the guided editor. */
export type StoryEntrySuggestions = ComponentType<{ fieldId: string; onAppend: (text: string) => void }>;

/** Optional guided editor beside the sheet's own plain-text backstory control. */
export const sheetStoryEntryPort = defineHostPort<ComponentType<{ slug: string; Suggestions?: StoryEntrySuggestions }>>("sheetStoryEntry");
