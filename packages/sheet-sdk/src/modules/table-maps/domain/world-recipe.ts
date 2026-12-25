import { NAME_STYLES, type NameStyle } from './city-name-dictionary';
import { ENGINE, invalid, oneOf, readFields, type RecipeResult } from './recipe-fields';

export const WORLD_V1 = { kind: 'world', version: 'world-v1', ...ENGINE, adapterVersion: 1,
  paletteVersion: 1, namingVersion: 1, grid: '512x320' } as const;
export interface WorldRecipeV1 extends Readonly<typeof WORLD_V1> {
  readonly seed: string;
  readonly land: 'archipelago' | 'continents' | 'pangaea';
  readonly climate: 'cold' | 'temperate' | 'warm';
  readonly palette: 'atlas' | 'parchment';
  readonly nameLocale: 'zh-TW' | 'en';
  readonly nameStyle?: Exclude<NameStyle, 'custom'>;
}

export function parseWorldRecipe(raw: unknown): RecipeResult<WorldRecipeV1> {
  const fields = readFields(raw, WORLD_V1, ['land', 'climate', 'palette'], ['nameStyle']);
  if (!fields.ok) return fields;
  const { value, seed, nameLocale } = fields;
  const { land, climate, palette, nameStyle } = value;
  if (!oneOf(land, ['archipelago', 'continents', 'pangaea'] as const) || !oneOf(climate, ['cold', 'temperate', 'warm'] as const)
    || !oneOf(palette, ['atlas', 'parchment'] as const)) return invalid;
  if (Object.hasOwn(value, 'nameStyle') && (!oneOf(nameStyle, NAME_STYLES) || nameStyle === 'custom')) return invalid;
  return { ok: true, recipe: { ...WORLD_V1, seed, land, climate, palette, nameLocale,
    ...(oneOf(nameStyle, NAME_STYLES) && nameStyle !== 'custom' ? { nameStyle } : {}) } };
}
