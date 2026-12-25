/** The targetless DSL grades only one kept dice group plus integer modifiers. */
export function singleGroupRoll(expression: string): { dice: string; modifier: number } | null {
  const match = /^(?:[a-z0-9]+:)?(\d+d(?:\d+|f)(?:k[hl]\d+)?)((?:[+-]\d+)*)$/.exec(expression.replace(/\s/g, "").toLowerCase());
  if (!match) return null;
  return { dice: match[1], modifier: (match[2].match(/[+-]\d+/g) ?? []).reduce((sum, n) => sum + Number(n), 0) };
}
