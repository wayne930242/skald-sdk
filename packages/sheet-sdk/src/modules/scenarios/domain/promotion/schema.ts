/**
 * What an author publishes about a scenario, apart from the scenario itself. `resolve.ts` checks one
 * locale of it; the package manifest and the compiled document wrap the same fields per locale with
 * the list of images the author made public. No CSS parser here: every reader loads the document schema.
 */
import { z } from "zod";
import { localizedOwn, ownFields, scenarioImageSchema } from "../schema-values";
import { PROMOTION_IMAGE_PATTERN } from "./assets";

const text = (max: number) => z.string().trim().min(1).max(max).refine((value) => !value.includes("\0"), "NUL");
export const promotionCopySchema = z.strictObject({
  teaser: text(1000),
  title: text(120).optional(),
  subtitle: text(120).optional(),
  kicker: text(100).optional(),
  players: text(80).optional(),
  duration: text(80).optional(),
  credit: text(500).optional(),
  version: text(40).optional(),
});
export const promotionSchema = promotionCopySchema.extend({
  cover: ownFields(z.strictObject({ asset: text(127), alt: text(300) })).optional(),
  theme: z.enum(["paper", "letter"]).optional(),
  animation: z.literal("cat-letter").optional(),
  // Validated separately: broken CSS must not take the public copy down with it.
  css: z.unknown().optional(),
});

/** `promotion/<name>.css` in the package. */
export const PROMOTION_CSS_PATTERN = /^promotion\/([a-z0-9]+(?:-[a-z0-9]+)*)\.css$/;
const imagePath = z.string().max(127).regex(PROMOTION_IMAGE_PATTERN);
const MAX_IMAGES = 20;

/** `promotion` in scenario.yaml: `css` names a file of the package. */
export const sourcePromotion = ownFields(z.strictObject({
  images: z.array(imagePath).max(MAX_IMAGES).refine((paths) => new Set(paths).size === paths.length, "duplicate image").optional(),
  locales: localizedOwn(promotionSchema.extend({ css: z.string().max(80).regex(PROMOTION_CSS_PATTERN).optional() })),
}));
export type SourcePromotion = z.infer<typeof sourcePromotion>;

/**
 * `promotion` in the compiled document: `css` holds the file's text. `images` is the whole public
 * list by package path, with its own asset records, so nothing reads the scenario's image table.
 */
export const storedPromotion = ownFields(z.strictObject({
  images: z.record(imagePath, scenarioImageSchema).refine((images) => Object.keys(images).length <= MAX_IMAGES, "too many images"),
  locales: localizedOwn(promotionSchema.extend({ css: z.string().max(32_768).optional() })),
})).superRefine(({ images, locales }, context) => {
  for (const [locale, copy] of Object.entries(locales)) {
    if (copy.cover && !Object.hasOwn(images, copy.cover.asset)) {
      context.addIssue({ code: "custom", path: ["locales", locale, "cover", "asset"], message: "not in promotion.images" });
    }
  }
});
export type ScenarioPromotion = z.infer<typeof storedPromotion>;

/**
 * The compiled document without its promotion, for every reader of the scenario. Publishing a
 * promotion is a separate decision; a GM's reader, import or library payload is not where it happens.
 */
export function withoutScenarioPromotion<T>(payload: T): T {
  if (!payload || typeof payload !== "object" || !Object.hasOwn(payload, "promotion")) return payload;
  const { promotion: _promotion, ...rest } = payload as T & { promotion: unknown };
  return rest as unknown as T;
}
