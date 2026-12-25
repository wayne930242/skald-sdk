/** Stable recipe keys; not the engine's vocabulary. Each dictionary entry is [English, zh-TW]. */
export const REGION_THEMES = ['quarter', 'market', 'sacred', 'craft', 'harbour', 'cemetery', 'wealthy', 'arena', 'guild', 'citadel', 'green', 'plaza', 'stores'] as const;
export const LANDMARK_THEMES = ['gate', 'harbour', 'sacred', 'citadel', 'well', 'hall', 'guild', 'tavern', 'stage', 'works', 'monument', 'lighthouse', 'gallows', 'landmark'] as const;
export const TITLE_TERRAINS = ['inland', 'river', 'coast'] as const;
export const CITY_V1_NAME_STYLES = ['fantasy', 'anglo', 'japan', 'taiwan', 'custom'] as const;
export const NAME_STYLES = [...CITY_V1_NAME_STYLES, 'chinese', 'arabic'] as const;
export type NameStyle = typeof NAME_STYLES[number];
export type RegionTheme = typeof REGION_THEMES[number];
export type LandmarkTheme = typeof LANDMARK_THEMES[number];
export type Pair = readonly [string, string];
type Join = 'space' | 'tight';
export interface CityNameDictionary {
  readonly roots: readonly Pair[];
  readonly regions: Readonly<Record<RegionTheme, Pair>>;
  readonly landmarks: Readonly<Record<LandmarkTheme, Pair>>;
  readonly titles: Readonly<Record<typeof TITLE_TERRAINS[number], Pair>>;
  readonly join: readonly [Join, Join];
}

type IssueCode = 'json' | 'object' | 'missing' | 'unknown' | 'roots' | 'pair' | 'word' | 'join' | 'size';
type Invalid = { ok: false; path: string; code: IssueCode };
export type DictionaryResult = { ok: true; dictionary: CityNameDictionary } | Invalid;
const bad = (path: string, code: IssueCode): Invalid => ({ ok: false, path, code });
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function fields(v: unknown, keys: readonly string[], path: string): Invalid | null {
  if (!object(v)) return bad(path, 'object');
  const at = (k: string) => path ? `${path}.${k}` : k;
  for (const k of keys) if (!Object.hasOwn(v, k)) return bad(at(k), 'missing');
  for (const k of Object.keys(v)) if (!keys.includes(k)) return bad(at(k), 'unknown');
  return null;
}
function pair(v: unknown, path: string): Invalid | null {
  if (!Array.isArray(v) || v.length !== 2) return bad(path, 'pair');
  for (let i = 0; i < 2; i++) {
    const s: unknown = v[i];
    if (typeof s !== 'string' || !s || s !== s.trim() || [...s].length > 24 || /[\p{Cc}\p{Cs}]/u.test(s)) return bad(`${path}[${i}]`, 'word');
  }
  return null;
}
export function validateDictionary(v: unknown): DictionaryResult {
  const groups = { regions: REGION_THEMES, landmarks: LANDMARK_THEMES, titles: TITLE_TERRAINS } as const;
  const shape = fields(v, ['roots', ...Object.keys(groups), 'join'], '');
  if (shape || !object(v)) return shape ?? bad('', 'object');
  if (!Array.isArray(v.roots) || !v.roots.length || v.roots.length > 64) return bad('roots', 'roots');
  for (let i = 0; i < v.roots.length; i++) { const issue = pair(v.roots[i], `roots[${i}]`); if (issue) return issue; }
  for (const [key, keys] of Object.entries(groups)) {
    const group = v[key];
    const issue = fields(group, keys, key);
    if (issue || !object(group)) return issue ?? bad(key, 'object');
    for (const k of keys) { const issue = pair(group[k], `${key}.${k}`); if (issue) return issue; }
  }
  if (!Array.isArray(v.join) || v.join.length !== 2 || !v.join.every(j => j === 'space' || j === 'tight')) return bad('join', 'join');
  return { ok: true, dictionary: v as unknown as CityNameDictionary };
}
export function readDictionary(text: string): DictionaryResult {
  if (text.length > 65536) return bad('', 'size');
  const fenced = /^```(?:json)?[^\S\n]*\r?\n([\s\S]*?)\r?\n```$/i.exec(text.trim());
  try { return validateDictionary(JSON.parse(fenced?.[1] ?? text)); } catch { return bad('', 'json'); }
}
