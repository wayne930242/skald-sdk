import type { Schema } from "@skald/types/schema";
import { COC7E_CLASSIC_SLUG, COC7E_FAMILY_SLUGS, isCoc7eFamilySlug, type Coc7eFamilySlug } from "@skald/types/system";
import { hostEditionRules } from "./host-edition";

/** The edition a schema plays by. A fork keeps its parent's markers but may carry its own system id. */
export function editionOf(schema: Pick<Schema, "system" | "fields">): Coc7eFamilySlug {
  if (isCoc7eFamilySlug(schema.system)) return schema.system;
  const san = schema.fields?.san;
  const markers = san?.type === "coc-tracked-resource" ? san.statusMarkers ?? [] : [];
  return markers.some(({ id }) => hostEditionRules?.markers.includes(id)) ? COC7E_FAMILY_SLUGS[1] : COC7E_CLASSIC_SLUG;
}
