import parseCss from "postcss/lib/parse";
import { promotionImage, type PromotionAssets } from "./assets";

/** These are author-facing selectors, not classes shared with the host document. */
export const PROMOTION_PARTS = ["letter", "kicker", "title", "subtitle", "cover", "teaser", "details"] as const;
type Part = (typeof PROMOTION_PARTS)[number];
export type PromotionStyles = Partial<Record<Part, Record<string, string>>>;
export interface PromotionCssIssue {
  path: "css";
  line: number;
  column: number;
  code: "css_invalid" | "css_limit" | "selector_forbidden" | "declaration_forbidden" | "asset_unavailable";
}

const colors = /^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|black|white|navy|maroon|teal|olive|purple|green|blue|red|gray|silver|currentColor)$/i;
const spacing = /^(?:0|(?:\d|[1-3]\d|4[0-8])px|(?:[0-2](?:\.\d{1,2})?|3)rem)$/;
const validators: Record<string, RegExp> = {
  color: colors,
  "background-color": colors,
  "font-family": /^(?:Georgia|Garamond|Arial|Verdana|system-ui|ui-serif|serif|sans-serif|monospace)(?:,\s*(?:serif|sans-serif|monospace))?$/i,
  "font-size": /^(?:(?:1[2-9]|[2-4]\d|5[0-6])px|(?:0\.[89]\d?|[12](?:\.\d{1,2})?|3)rem)$/,
  "font-weight": /^(?:normal|bold|[1-9]00)$/,
  "font-style": /^(?:normal|italic)$/,
  "line-height": /^(?:1(?:\.\d{1,2})?|2)$/,
  "text-align": /^(?:left|right|center|start|end|justify)$/,
  "border-radius": spacing,
  "background-size": /^(?:contain|cover|auto)$/,
  "background-position": /^(?:center|top|bottom|left|right)$/,
  "background-repeat": /^(?:repeat|no-repeat|repeat-x|repeat-y)$/,
};

function validValue(property: string, value: string) {
  if (property === "padding" || property === "margin") {
    const lengths = value.split(/\s+/);
    return lengths.length <= 4 && lengths.every((length) => spacing.test(length));
  }
  return Object.hasOwn(validators, property) && validators[property].test(value);
}

interface Compilation {
  styles: PromotionStyles;
  issues: PromotionCssIssue[];
}

function reject(code: PromotionCssIssue["code"], at?: { line?: number; column?: number }): Compilation {
  return { styles: {}, issues: [{ path: "css", code, line: at?.line ?? 1, column: at?.column ?? 1 }] };
}

const parts = new Map<string, Part>(PROMOTION_PARTS.map((part) => [`.${part}`, part]));

/** Reuse the template compiler's PostCSS parser, but never serialize author tokens or selectors.
 * Each declaration becomes a bounded inline property on a specific node of this instance. */
export function compilePromotionCss(css: unknown, assets: PromotionAssets): Compilation {
  if (typeof css !== "string" || css.includes("\0")) return reject("css_invalid");
  if (css.length > 32_768 || new TextEncoder().encode(css).length > 32_768) return reject("css_limit");
  let root;
  try {
    // A sourceMappingURL comment must never make Node load a local file during SDK validation.
    root = parseCss(css, { from: undefined, map: false });
  } catch (error) {
    return reject("css_invalid", error as { line?: number; column?: number });
  }
  const styles: PromotionStyles = {};
  let rules = 0;
  for (const rule of root.nodes) {
    if (rule.type === "comment") continue;
    if (rule.type !== "rule") return reject("selector_forbidden", rule.source?.start);
    if (++rules > 256) return reject("css_limit", rule.source?.start);
    const targets = new Set<Part>();
    for (const selector of rule.selector.split(",")) {
      const part = parts.get(selector.trim());
      if (!part) return reject("selector_forbidden", rule.source?.start);
      targets.add(part);
    }
    for (const node of rule.nodes) {
      if (node.type === "comment") continue;
      const start = node.source?.start;
      if (node.type !== "decl" || node.important) return reject("declaration_forbidden", start);
      const property = node.prop === "background" ? "background-color" : node.prop;
      let value = node.value.trim();
      if (property === "background-image") {
        const match = /^url\(\s*(["']?)(images\/[^\s"'()]+)\1\s*\)$/.exec(value);
        const url = match && promotionImage(match[2], assets);
        if (!url) return reject("asset_unavailable", start);
        value = `url("${url}")`;
      } else if (!validValue(property, value)) {
        return reject("declaration_forbidden", start);
      }
      const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      for (const part of targets) (styles[part] ??= {})[key] = value;
    }
  }
  return { styles, issues: [] };
}
