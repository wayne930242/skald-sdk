/**
 * The occupation skill point formula of a custom occupation (`customOccupationFormula`): the
 * primary characteristic × its multiplier, plus a second one when used. The template's settings
 * panel and the play view's occupation dialog both read it.
 */
export function customOccupationFormulaSource(config: unknown): string {
  const formula = (config !== null && typeof config === "object" ? config : {}) as Record<string, unknown>;
  const primaryAttribute = (formula.primaryAttribute as string | undefined) || "edu";
  const primaryMultiplier = Number(formula.primaryMultiplier || 4) || 4;
  const useSecondaryAttribute = Boolean(formula.useSecondaryAttribute);
  const secondaryAttribute = (formula.secondaryAttribute as string | undefined) || "int";
  const secondaryMultiplier = Number(formula.secondaryMultiplier || 2) || 2;
  return useSecondaryAttribute
    ? `=[${primaryAttribute}] * ${primaryMultiplier} + [${secondaryAttribute}] * ${secondaryMultiplier}`
    : `=[${primaryAttribute}] * ${primaryMultiplier}`;
}
