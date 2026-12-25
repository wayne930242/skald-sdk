import { expect, it } from "vitest";
import { createRollEvaluator, type RollRulesDefinition } from "@skald/dice";
import { gradeInlineTotal } from "./simple-roll-extras";

const rules: RollRulesDefinition = { default: "check", rules: { check: { type: "roll-over", dice: "2d6", totalRollDice: ["2d6"], successLevels: [
  { id: "min", label: "Minimum", condition: "{{@natural == 2}}" },
  { id: "max", label: "Maximum", condition: "{{@natural == 12}}" },
  { id: "normal", label: "Other", condition: "{{@total >= -100}}" },
] } } };
it("keeps natural dice distinct from final totals with any number of flat modifiers", () => {
  expect(gradeInlineTotal(10, "2D6+10-2", rules)).toBe("min");
  expect(gradeInlineTotal(6, "2d6-6", rules)).toBe("max");
  expect(gradeInlineTotal(12, "2d6+2", rules)).toBe("normal");
  expect(gradeInlineTotal(12, "2d6+1d6", rules)).toBeUndefined();
  expect(createRollEvaluator(rules).evaluateSuccessLevel("check", 12, 0)?.id).toBe("max");
});
