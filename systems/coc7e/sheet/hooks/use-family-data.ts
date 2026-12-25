"use client";

import { useSystemOptional } from "@skald/sheet-sdk/components/providers/system-provider";
import { useTemplateEditorSystemSlug } from "@skald/sheet-sdk/components/providers/template-editor-system-context";
import { editionOf } from "@skald/system-coc7e/domain/play/edition-of";
import {
  getCoc7eFamilyData,
  type Coc7eFamilyData,
} from "@skald/system-coc7e/public/family-data";

/**
 * Bundled data of the CoC 7e family edition the component renders under
 * (`SystemProvider`). A fork carries its own system id, so the edition comes
 * from its schema. Outside a provider it follows the template editor's System,
 * else the classic System's.
 */
export function useCoc7eFamilyData(): Coc7eFamilyData {
  const providerSchema = useSystemOptional()?.schema;
  const editorSystemSlug = useTemplateEditorSystemSlug();
  return getCoc7eFamilyData(providerSchema ? editionOf(providerSchema) : editorSystemSlug);
}
