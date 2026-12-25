import { CITY_V1_NAME_STYLES, NAME_STYLES, validateDictionary, type CityNameDictionary, type NameStyle } from './city-name-dictionary';
import { ENGINE, invalid, oneOf, readFields, record, type RecipeResult } from './recipe-fields';

export const CITY_V1 = { kind: 'city', version: 'city-v1', ...ENGINE, adapterVersion: 1, paletteVersion: 1, namingVersion: 1 } as const;
export const CITY_V2 = { kind: 'city', version: 'city-v2', ...ENGINE, adapterVersion: 2, paletteVersion: 2, namingVersion: 2 } as const;
export const CITY_POPULATION = { small: 2200, medium: 4000, large: 8000 } as const;
export const CITY_LAYOUTS = {
  western: ['organic', 'castrum', 'bastide'], eastern: ['organic', 'lifang'],
  wa: ['organic', 'jobo', 'jokamachi'], islamic: ['organic', 'medina'],
} as const;
export const CITY_PALETTES = ['ink', 'parchment', 'colour', 'blueprint', 'woodblock', 'kiriezu'] as const;
export type CityCulture = keyof typeof CITY_LAYOUTS;
export type CityLayout = typeof CITY_LAYOUTS[CityCulture][number];
type CityPlan = { [C in CityCulture]: { readonly culture: C; readonly layout: typeof CITY_LAYOUTS[C][number] } }[CityCulture];

interface CityFields {
  readonly seed: string;
  readonly scale: keyof typeof CITY_POPULATION;
  readonly terrain: 'inland' | 'river' | 'coast';
  readonly walls: 'auto' | 'none' | 'stone';
  readonly nameLocale: 'zh-TW' | 'en';
  /** Custom only. Absent on names-only maps whose dictionary exceeded the wire budget. */
  readonly dictionary?: CityNameDictionary;
}
export interface CityRecipeV1 extends Readonly<typeof CITY_V1>, CityFields {
  readonly palette: 'ink' | 'parchment';
  readonly nameStyle?: typeof CITY_V1_NAME_STYLES[number];
}
export type CityRecipeV2 = Readonly<typeof CITY_V2> & CityFields & CityPlan & {
  readonly palette: typeof CITY_PALETTES[number]; readonly nameStyle?: NameStyle;
};
export type CityRecipeResult = RecipeResult<CityRecipeV1>;
/** A city recipe this build can generate: city-v1 only replays saved maps, new maps are city-v2. */
export type CityRecipe = CityRecipeV1 | CityRecipeV2;
export type CityPalette = CityRecipe['palette'];
/** The engine's plan for a layout key: Heian-style jōbō is upstream's wa lifang. */
export const UPSTREAM_PLAN = {
  organic: 'organic', castrum: 'castrum', bastide: 'bastide', lifang: 'lifang', jobo: 'lifang', jokamachi: 'jokamachi', medina: 'medina',
} as const satisfies Readonly<Record<CityLayout, string>>;

function cityFields<S extends NameStyle>(raw: unknown, fixed: typeof CITY_V1 | typeof CITY_V2, styles: readonly S[]) {
  const fields = readFields(raw, fixed, ['scale', 'terrain', 'walls', 'palette', ...(fixed === CITY_V2 ? ['culture', 'layout'] : [])], ['nameStyle', 'dictionary']);
  if (!fields.ok) return fields;
  const { value, seed, nameLocale } = fields;
  const { scale, terrain, walls, palette } = value;
  if (!oneOf(scale, ['small', 'medium', 'large'] as const) || !oneOf(terrain, ['inland', 'river', 'coast'] as const)
    || !oneOf(walls, ['auto', 'none', 'stone'] as const)) return invalid;
  const style = value.nameStyle;
  if (Object.hasOwn(value, 'nameStyle') && !oneOf(style, styles)) return invalid;
  const dictionary = Object.hasOwn(value, 'dictionary') ? validateDictionary(value.dictionary) : null;
  if (dictionary && (style !== 'custom' || !dictionary.ok)) return invalid;
  return { ok: true, value, palette, settings: { seed, scale, terrain, walls }, naming: { nameLocale,
    ...(oneOf(style, styles) ? { nameStyle: style } : {}), ...(dictionary?.ok ? { dictionary: dictionary.dictionary } : {}),
  } } as const;
}

/** Original city-v1 replay entry point. Its field order and accepted presets stay frozen. */
export function parseCityRecipe(raw: unknown): CityRecipeResult {
  const fields = cityFields(raw, CITY_V1, CITY_V1_NAME_STYLES);
  if (!fields.ok) return fields;
  const { settings, naming, palette } = fields;
  if (!oneOf(palette, ['ink', 'parchment'] as const)) return invalid;
  return { ok: true, recipe: { ...CITY_V1, ...settings, palette, ...naming } };
}

export function parseCityRecipeV2(raw: unknown): RecipeResult<CityRecipeV2> {
  const fields = cityFields(raw, CITY_V2, NAME_STYLES);
  if (!fields.ok) return fields;
  const { settings, naming, palette, value: { culture, layout } } = fields;
  if (!oneOf(palette, CITY_PALETTES)) return invalid;
  if (typeof culture !== 'string' || !Object.hasOwn(CITY_LAYOUTS, culture) || !oneOf(layout, CITY_LAYOUTS[culture as CityCulture])) return invalid;
  // The lookup above checks this pair together, not just the union of all layout keys.
  const plan = { culture, layout } as CityPlan;
  return { ok: true, recipe: { ...CITY_V2, ...settings, palette, ...naming, ...plan } };
}

/** Either city version, by its `version`; anything else is read as city-v1 and refused as that. */
export function parseAnyCityRecipe(raw: unknown): RecipeResult<CityRecipe> {
  return record(raw) && raw.version === CITY_V2.version ? parseCityRecipeV2(raw) : parseCityRecipe(raw);
}
