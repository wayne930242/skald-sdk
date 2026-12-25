import type { ScenarioImage } from "../document";
import type { Report } from "../markdown-file";
import { resolveScenarioPromotion } from "./resolve";
import type { ScenarioPromotion, SourcePromotion } from "./schema";

interface PromotionPackage {
  /** Where the manifest is, for problems in its fields. */
  manifestPath: string;
  /** Package path → text. */
  source: Readonly<Record<string, string>>;
  /** Every image file in the package, valid or not, and the records of the valid ones, by name. */
  imageNames: ReadonlySet<string>;
  images: Readonly<Record<string, ScenarioImage>>;
}

/**
 * Copies the images the author listed and the CSS they named, then runs each locale through the
 * resolver the public page uses. It sees only the listed images, so a cover or a background taken
 * from the scenario's own illustrations fails here instead of becoming public.
 */
export function compilePromotion(promotion: SourcePromotion, { manifestPath, source, imageNames, images }: PromotionPackage, report: Report): ScenarioPromotion {
  const compiled: ScenarioPromotion = { images: {}, locales: {} };
  for (const path of promotion.images ?? []) {
    const name = path.slice("images/".length);
    if (Object.hasOwn(images, name)) compiled.images[path] = images[name];
    else if (!imageNames.has(name)) report("unknown-ref", manifestPath, undefined, `promotion.images: ${path}`);
  }
  // The final URL is the page's to build. The asset path has the same shape, which is all the resolver checks.
  const publicAssets = Object.fromEntries((promotion.images ?? []).map((path) => [path, `/${compiled.images[path]?.assetPath ?? "unread"}`]));
  const reported = new Set<string>();
  for (const [locale, { css: cssPath, ...copy }] of Object.entries(promotion.locales)) {
    const where = `promotion.locales.${locale}`;
    const css = cssPath === undefined ? undefined : source[cssPath];
    if (cssPath !== undefined && css === undefined) report("missing-file", cssPath, undefined, `${where}.css`);
    const stored = { ...copy, ...(css === undefined ? {} : { css }) };
    compiled.locales[locale as keyof typeof compiled.locales] = stored;
    for (const issue of resolveScenarioPromotion(stored, { publicAssets }).issues) {
      if ("line" in issue) {
        // Languages usually share one stylesheet.
        if (!reported.has(cssPath!)) report("promotion-css", cssPath!, issue.line, `${issue.code} (column ${issue.column})`);
        reported.add(cssPath!);
      } else if (issue.code === "asset_unavailable") {
        report("promotion-image", manifestPath, undefined, `${where}.${issue.path}: ${copy.cover?.asset} is not in promotion.images`);
      } else {
        report("manifest-invalid", manifestPath, undefined, `${where}.${issue.path}`);
      }
    }
  }
  return compiled;
}
