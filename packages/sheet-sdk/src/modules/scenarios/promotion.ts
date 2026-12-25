// Pure SDK / web boundary. The preview component lives in ui/promotion/scenario-promotion.
import { z } from "zod";
import { isSourceLicence, type LibraryLocale, type SourceLicence } from "@skald/sheet-sdk/modules/library/licensing";
import { isSafeExternalUrl } from "./domain/schema-values";
import { storedPromotion } from "./domain/promotion/schema";
import { resolveScenarioPromotion } from "./domain/promotion/resolve";
export {
  resolveScenarioPromotion,
  type PromotionIssue,
  type PromotionMetadata,
  type PromotionOptions,
  type PromotionTheme,
  type PublicScenarioPromotion,
  type ResolvedScenarioPromotion,
} from "./domain/promotion/resolve";
export type { PromotionAssets } from "./domain/promotion/assets";
export { PROMOTION_PARTS, type PromotionStyles } from "./domain/promotion/styles";

interface PromotionInput {
  locale: LibraryLocale;
  promotion: unknown;
  /** Only the public listing, used by older scenarios without an author page. */
  listing: { title: string; summary: string; credits: unknown };
  system: string | null;
  licence: string;
  source: unknown;
  imageUrl: (assetPath: string) => string | undefined;
}

const credits = z.array(z.string().trim().min(1).max(300)).max(50);
const attribution = z.object({
  authors: z.array(z.string().trim().min(1).max(200)).min(1).max(50),
  title: z.string().trim().min(1).max(200),
  notice: z.string().max(2000).nullish(),
  publisher: z.string().max(200).nullish(),
  licence: z.custom<SourceLicence>(isSourceLicence),
  url: z.string().refine(isSafeExternalUrl).nullish().catch(null),
});

/** The only work-page props crossing the server/client boundary. No raw CSS, image registry,
 * compiler diagnostics, untranslated copies or unselected parts of a source attribution. */
export function resolvePromotionPage(input: PromotionInput) {
  const parsed = storedPromotion.safeParse(input.promotion);
  const copy = parsed.success ? parsed.data.locales[input.locale] : undefined;
  const assets: Record<string, string> = {};
  if (parsed.success && copy) {
    for (const [name, image] of Object.entries(parsed.data.images)) {
      const url = input.imageUrl(image.assetPath);
      if (url) assets[name] = url;
    }
  }
  const { title, summary } = input.listing;
  const payload = input.promotion == null ? { title, teaser: summary || title } : copy;
  const { content, metadata, styles, animation, theme } = resolveScenarioPromotion(payload, { publicAssets: assets });
  const source = attribution.safeParse(input.source);
  const lines = credits.safeParse(input.listing.credits);
  return {
    locale: input.locale, system: input.system, licence: input.licence,
    view: { content, metadata, styles, animation, theme },
    source: source.success ? source.data : null,
    credits: content?.credit ? [content.credit] : lines.success ? lines.data : [],
  };
}

export type PublicPromotionPage = ReturnType<typeof resolvePromotionPage>;
