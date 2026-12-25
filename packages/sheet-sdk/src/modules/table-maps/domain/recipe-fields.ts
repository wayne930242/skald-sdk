export const ENGINE = { engine: 'cartographer', engineCommit: 'b44e02ae14771ac374a1a056029c080c90b2947d' } as const;
export const invalid = { ok: false, code: 'invalid' } as const;
export const unsupported = { ok: false, code: 'unsupported' } as const;
export type RecipeResult<T> = { ok: true; recipe: T } | typeof invalid | typeof unsupported;
export const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const oneOf = <T extends string>(v: unknown, choices: readonly T[]): v is T => choices.some(choice => choice === v);

/** Check the pinned versions before settings: future versions may have different keys. */
export function readFields(raw: unknown, fixed: Record<string, string | number>, required: string[], optional: string[]) {
  if (!record(raw)) return invalid;
  for (const [k, v] of Object.entries(fixed)) {
    if (typeof raw[k] !== typeof v) return invalid;
    if (raw[k] !== v) return unsupported;
  }
  const keys = [...Object.keys(fixed), 'seed', 'nameLocale', ...required];
  if (!keys.every(k => Object.hasOwn(raw, k)) || Object.keys(raw).some(k => !keys.includes(k) && !optional.includes(k))) return invalid;
  if (typeof raw.seed !== 'string' || !oneOf(raw.nameLocale, ['zh-TW', 'en'] as const)) return invalid;
  const seed = raw.seed.trim().normalize('NFC');
  // PostgreSQL jsonb cannot represent NUL or unpaired surrogates.
  if (!seed || seed.length > 128 || [...seed].length > 64 || seed.includes('\0') || /[\uD800-\uDFFF]/u.test(seed)) return invalid;
  return { ok: true, value: raw, seed, nameLocale: raw.nameLocale } as const;
}
