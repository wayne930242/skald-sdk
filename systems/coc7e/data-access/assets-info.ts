import type { CalculatedAssets, CreditSettings } from "../domain/types";
import { calculateAssets } from "./helpers";

/** The card's `assetsInfo`: what the credit rating section shows. */
export type AssetsInfo = Pick<CalculatedAssets, "hasFormula" | "spendingLevel" | "cash" | "assets" | "currency" | "currencyPosition"> & {
  description: string;
};

/**
 * The card's assets from its credit rating skill, era and credit settings, as 計算 shows them.
 * `describe` reads a `creditRating` message by its key under that namespace.
 */
export function assetsInfoFor(
  data: Record<string, unknown>,
  systemSlug: string,
  describe: (key: string) => string,
): AssetsInfo {
  const skills = data.skills as Array<{ id: string; value: number }> | undefined;
  const creditRating = skills?.find((skill) => skill.id === "credit_rating")?.value || 0;
  const era = (data.era as string) || "1920s";
  const result = calculateAssets(creditRating, era, data.creditSettings as CreditSettings | undefined, systemSlug);
  const descriptionSubKey = result.descriptionKey.replace("creditRating.", "");
  return {
    hasFormula: result.hasFormula,
    spendingLevel: result.spendingLevel,
    cash: result.cash,
    assets: result.assets,
    description: result.descriptionText ?? (descriptionSubKey ? describe(descriptionSubKey) : ""),
    currency: result.currency,
    currencyPosition: result.currencyPosition,
  };
}
