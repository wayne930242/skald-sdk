import { parseAnyCityRecipe, type CityRecipe } from './city-recipe';
import { record, type RecipeResult } from './recipe-fields';
import { parseWorldRecipe, type WorldRecipeV1 } from './world-recipe';

export * from './city-recipe';
export * from './world-recipe';
export type GenerationRecipe = CityRecipe | WorldRecipeV1;

export function parseGenerationRecipe(raw: unknown): RecipeResult<GenerationRecipe> {
  if (record(raw) && raw.kind === 'world') return parseWorldRecipe(raw);
  return parseAnyCityRecipe(raw);
}

export const GENERATED_PLACE_LIMITS = {
  city: { minRegions: 4, maxRegions: 12, minLandmarks: 4, maxLandmarks: 16 },
  world: { minRegions: 0, maxRegions: 0, minLandmarks: 4, maxLandmarks: 24 },
} as const;
export const GENERATED_MAP_LIMITS = {
  ...GENERATED_PLACE_LIMITS.city, polygonPoints: 32,
  imageSide: 2048, fallbackSide: 1536, imageBytes: 3 * 1024 * 1024, manifestBytes: 24 * 1024,
} as const;
