import { cleanGeometry, CUSTOM_MAP_LIMITS } from './custom-map';
import type { GeneratedMapManifest, GeneratedPlaceInput } from './commands';
import { GENERATED_MAP_LIMITS as limits, GENERATED_PLACE_LIMITS, parseGenerationRecipe, type GenerationRecipe } from './generation-recipe';

export type GeneratedManifestError = 'too_large' | 'invalid' | 'unsupported' | 'place_count' | 'place_name' | 'place_geometry';
export type GeneratedManifestResult =
  | { readonly ok: true; readonly manifest: GeneratedMapManifest }
  | { readonly ok: false; readonly code: GeneratedManifestError };

function exactRecord(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

const tooLarge = (text: string) => text.length > limits.manifestBytes || new TextEncoder().encode(text).byteLength > limits.manifestBytes;

/** PostgreSQL jsonb::text adds one space after each separator outside strings. */
function fitsRecipe(recipe: GenerationRecipe): boolean {
  const text = JSON.stringify(recipe);
  const spaces = text.replace(/"(?:\\.|[^"\\])*"/g, '').match(/[:,]/g)?.length ?? 0;
  return new TextEncoder().encode(text).length + spaces <= 4096;
}

/** Keep a small custom dictionary for exact replay. The fallback saves the actual names in places,
 * just like manual edits, and records that a dictionary must be supplied to generate again. */
export function forStorage(recipe: GenerationRecipe, places: GeneratedMapManifest['places']): GeneratedMapManifest {
  if (recipe.kind === 'city' && recipe.dictionary && (!fitsRecipe(recipe) || tooLarge(JSON.stringify({ recipe, places })))) {
    const { dictionary: _dictionary, ...settings } = recipe;
    return { recipe: settings, places };
  }
  return { recipe, places };
}

/** Pass the original multipart text to include whitespace in the wire limit. A producer or a
 * JSONB reader may supply the decoded JSON object instead; its compact encoding is measured. */
export function parseGeneratedMapManifest(raw: unknown): GeneratedManifestResult {
  let value = raw;
  try {
    if (typeof raw === 'string') {
      if (tooLarge(raw)) return { ok: false, code: 'too_large' };
      value = JSON.parse(raw);
    } else {
      const text = JSON.stringify(raw);
      if (text === undefined) return { ok: false, code: 'invalid' };
      if (tooLarge(text)) return { ok: false, code: 'too_large' };
      value = JSON.parse(text); // Validate exactly the JSON the caller can transport (holes become null).
    }
  } catch { return { ok: false, code: 'invalid' }; }
  if (!exactRecord(value, ['recipe', 'places']) || !Array.isArray(value.places)) return { ok: false, code: 'invalid' };
  const parsed = parseGenerationRecipe(value.recipe);
  if (!parsed.ok) return parsed;
  if (!fitsRecipe(parsed.recipe)) return { ok: false, code: 'too_large' };
  const bounds = GENERATED_PLACE_LIMITS[parsed.recipe.kind];
  if (value.places.length > bounds.maxRegions + bounds.maxLandmarks) return { ok: false, code: 'place_count' };
  const places: GeneratedPlaceInput[] = [];
  let regions = 0, landmarks = 0;
  for (const row of value.places) {
    if (!exactRecord(row, ['kind', 'name', 'geometry'])) return { ok: false, code: 'invalid' };
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name || [...name].length > CUSTOM_MAP_LIMITS.placeName || name.includes('\0') || /[\uD800-\uDFFF]/u.test(name)) {
      return { ok: false, code: 'place_name' };
    }
    if (exactRecord(row.geometry, ['circle']) && exactRecord(row.geometry.circle, ['centre', 'radius'])
      && typeof row.geometry.circle.radius === 'number' && row.geometry.circle.radius > CUSTOM_MAP_LIMITS.maxRadius) {
      return { ok: false, code: 'place_geometry' };
    }
    const geometry = cleanGeometry(row.geometry);
    if (!geometry) return { ok: false, code: 'place_geometry' };
    if (row.kind === 'region' && 'polygon' in geometry && geometry.polygon.length <= limits.polygonPoints) {
      regions++;
      places.push({ kind: 'region', name, geometry });
    } else if (row.kind === 'landmark' && 'circle' in geometry) {
      landmarks++;
      places.push({ kind: 'landmark', name, geometry });
    } else return { ok: false, code: 'place_geometry' };
  }
  if (regions < bounds.minRegions || regions > bounds.maxRegions || landmarks < bounds.minLandmarks || landmarks > bounds.maxLandmarks) {
    return { ok: false, code: 'place_count' };
  }
  const manifest = { recipe: parsed.recipe, places };
  return tooLarge(JSON.stringify(manifest)) ? { ok: false, code: 'too_large' } : { ok: true, manifest };
}
