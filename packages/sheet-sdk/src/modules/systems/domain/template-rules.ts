import type { ComponentType } from "react";

/**
 * A System's editor of a template draft's versioned rules (`source.systemRules[slug]`), shown in
 * the template editor's rules tab. The editor proposes a whole new part; the draft keeps it only
 * when the System's own parser accepts it, so publishing still validates what is saved. Part of
 * the sheet SDK boundary: nothing here touches Supabase or the environment.
 */
export interface TemplateRulesEditorProps {
  /** The System's part of the draft's `systemRules`. */
  readonly rules: unknown;
  readonly onChange: (rules: unknown) => void;
  readonly disabled?: boolean;
}

/** What `plugins/registry.template-rules.ui.ts` loads for one System. */
export interface TemplateRulesEditorEntry {
  readonly Editor: ComponentType<TemplateRulesEditorProps>;
  readonly loadMessages: (locale: string) => Promise<Record<string, unknown>>;
}
