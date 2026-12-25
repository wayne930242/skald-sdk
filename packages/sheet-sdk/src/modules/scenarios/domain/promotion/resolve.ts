import type { z } from "zod";
import { promotionImage, type PromotionAssets } from "./assets";
import { promotionCopySchema, promotionSchema } from "./schema";
import { compilePromotionCss, type PromotionCssIssue, type PromotionStyles } from "./styles";

// A missing public field must stay missing even on objects with inherited defaults.
function ownFields(input: unknown) {
  return input && typeof input === "object" && !Array.isArray(input) ? { ...input } : input;
}

function singleLineTitle(title: string) {
  // Join adjacent Han characters directly, but keep words on separate lines apart.
  return title
    .replace(/(\p{Script=Han})\s*[\r\n\u2028\u2029]\s*(?=\p{Script=Han})/gu, "$1")
    .replace(/\s*[\r\n\u2028\u2029]\s*/g, " ");
}

/** One locale of independently published content. An old public summary may be supplied as teaser. */
export type PublicScenarioPromotion = Omit<z.infer<typeof promotionSchema>, "css"> & { css?: string };
export type PromotionIssue = PromotionCssIssue | { path: string; code: "invalid_field" | "asset_unavailable" };
export type PromotionTheme = NonNullable<PublicScenarioPromotion["theme"]>;
export interface PromotionOptions {
  publicAssets?: PromotionAssets;
  /** The table's choice, never a field in the author's data. */
  themeOverride?: "paper";
}
export interface PromotionMetadata {
  title?: string;
  description?: string;
  image?: { url: string; alt: string };
}
export interface ResolvedScenarioPromotion {
  content: z.infer<typeof promotionCopySchema> | null;
  metadata: PromotionMetadata;
  theme: PromotionTheme;
  animation?: PublicScenarioPromotion["animation"];
  styles: PromotionStyles;
  issues: PromotionIssue[];
}

/** Use the same boundary for SDK validation, social metadata and rendering. No document, draft,
 * fallback image registry, table identifier or authorization data is an input to this operation. */
export function resolveScenarioPromotion(
  payload: unknown,
  { publicAssets = {}, themeOverride }: PromotionOptions = {},
): ResolvedScenarioPromotion {
  const empty: ResolvedScenarioPromotion = { content: null, metadata: {}, theme: "paper", styles: {}, issues: [] };
  if (payload == null) return empty;
  const parsed = promotionSchema.safeParse(ownFields(payload));
  if (!parsed.success) {
    // Do not echo the offending value, private field names, or a parser's source excerpt.
    empty.issues = parsed.error.issues.map((issue) => ({ code: "invalid_field", path: issue.path.join(".") || "promotion" }));
    return empty;
  }
  const { css, theme, animation, cover, ...content } = parsed.data;
  const metadata: PromotionMetadata = { description: content.teaser };
  if (content.title) metadata.title = singleLineTitle(content.title);
  const issues: PromotionIssue[] = [];
  if (cover) {
    const url = promotionImage(cover.asset, publicAssets);
    if (url) metadata.image = { url, alt: cover.alt };
    else issues.push({ path: "cover.asset", code: "asset_unavailable" });
  }
  const builtIn: ResolvedScenarioPromotion = { content, metadata, theme: "paper", styles: {}, issues };
  if (themeOverride === "paper") return builtIn;
  const compiled = css === undefined ? { styles: {}, issues: [] } : compilePromotionCss(css, publicAssets);
  if (compiled.issues.length) return { ...builtIn, issues: [...issues, ...compiled.issues] };
  return { content, metadata, theme: theme ?? (animation ? "letter" : "paper"), animation, styles: compiled.styles, issues };
}
