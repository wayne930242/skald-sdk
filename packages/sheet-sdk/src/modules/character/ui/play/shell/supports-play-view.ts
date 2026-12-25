import type { LoadedSystem } from "@skald/types/system";

export interface PlayViewRequirement {
  /** The system id the play view belongs to; absent: any system the adapter is registered for. */
  slug?: string;
  /** The schema fields the play view reads and writes. */
  fields: readonly string[];
}

/**
 * A play view is the built-in template's presentation: a fork or a user template keeps its own
 * layout (its added fields would not show in play), so the generic renderer shows the fields it chose.
 */
export function supportsPlayView(system: LoadedSystem, { slug, fields }: PlayViewRequirement): boolean {
  if (system.runtime?.builtinTemplate !== true) return false;
  if (slug !== undefined && system.config?.id !== slug) return false;
  const schemaFields = system.schema?.fields ?? {};
  return fields.every((id) => Object.hasOwn(schemaFields, id));
}
