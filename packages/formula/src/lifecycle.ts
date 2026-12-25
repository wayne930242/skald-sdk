import { evaluateFormula } from "./evaluator";
import { buildListRowDerivedOverrideKey } from "./list-totals";
import type {
  CompiledFormula,
  FormulaDependencyGraph,
  FormulaEvaluationContext,
  FormulaLifecycleIssue,
  FormulaLifecyclePhase,
  FormulaLifecycleResult,
  FormulaValue,
} from "./types";

function isFormulaValue(value: unknown): value is FormulaValue {
  return (
    typeof value === "number" ||
    typeof value === "string" ||
    typeof value === "boolean"
  );
}

function targetValues(
  formula: CompiledFormula,
  context: FormulaEvaluationContext
): Record<string, FormulaValue | undefined> {
  if (formula.location.scope === "list-row") {
    context.row ??= {};
    return context.row;
  }
  return context.character;
}

/**
 * One row formula over every row of its List, for the totals that read it. A row not filled in yet
 * has no value and is passed over; one whose formula fails (a division by zero) becomes NaN, and so
 * does each formula that reads it, so that the total fails instead of leaving the row out.
 */
function evaluateRows(
  formula: CompiledFormula,
  context: FormulaEvaluationContext,
  derivedOverrides: Record<string, unknown>
): void {
  const { listFieldId = "" } = formula.location;
  for (const row of context.lists?.[listFieldId] ?? []) {
    const override = typeof row.id === "string"
      ? derivedOverrides[buildListRowDerivedOverrideKey(listFieldId, row.id, formula.targetFieldId)]
      : undefined;
    if (isFormulaValue(override) && typeof override === formula.resultType) {
      row[formula.targetFieldId] = override;
      continue;
    }
    const result = evaluateFormula(formula, { ...context, row });
    row[formula.targetFieldId] = result.status === "value"
      ? result.value
      : result.error.category === "reference_not_found" ? undefined : Number.NaN;
  }
}

/**
 * Evaluates `formulas` in the graph's order. With `inputContext.lists` (`characterEvaluationInputs`)
 * and no `row`, a row formula runs over all rows of its List and only feeds the totals.
 */
export function evaluateFormulaLifecycle(
  formulas: CompiledFormula[],
  graph: FormulaDependencyGraph,
  inputContext: FormulaEvaluationContext,
  derivedOverrides: Record<string, unknown> = {},
  phase: FormulaLifecyclePhase = "runtime"
): FormulaLifecycleResult {
  const context: FormulaEvaluationContext = {
    ...inputContext,
    character: { ...inputContext.character },
    row: inputContext.row ? { ...inputContext.row } : undefined,
    ...(inputContext.lists && {
      lists: Object.fromEntries(
        Object.entries(inputContext.lists).map(([listFieldId, rows]) => [listFieldId, rows.map((row) => ({ ...row }))])
      ),
    }),
  };
  const overRows = (formula: CompiledFormula): boolean =>
    formula.location.scope === "list-row" && !!inputContext.lists && !inputContext.row;
  // The character's values that could not be worked out, as NaN: only the rows of a total read them
  const failed: Record<string, FormulaValue> = {};
  const issues: FormulaLifecycleIssue[] = [];
  const defaultValues: Record<string, FormulaValue> = {};
  const derivedValues: Record<string, FormulaValue> = {};
  const formulaById = new Map(formulas.map((formula) => [formula.formulaId, formula]));
  const derivedByTarget = new Map(
    formulas
      .filter((formula) => formula.kind === "derived" && !overRows(formula))
      .map((formula) => [formula.targetFieldId, formula])
  );

  for (const [fieldId, override] of Object.entries(derivedOverrides)) {
    const formula = derivedByTarget.get(fieldId);
    if (!formula || !isFormulaValue(override) || typeof override !== formula.resultType) {
      issues.push({
        category: "override_incompatible",
        formulaId: formula?.formulaId ?? "derived-overrides",
        targetFieldId: fieldId,
        message: `Derived override ${fieldId} is not compatible with the formula set.`,
      });
    }
  }

  for (const formulaId of graph.order) {
    const formula = formulaById.get(formulaId);
    if (!formula) continue;
    if (overRows(formula)) {
      if (formula.kind === "derived") evaluateRows(formula, { ...context, character: { ...context.character, ...failed } }, derivedOverrides);
      continue;
    }
    const values = targetValues(formula, context);

    if (formula.kind === "default") {
      if (
        phase !== "initialize" ||
        (Object.hasOwn(values, formula.targetFieldId) &&
          values[formula.targetFieldId] !== undefined)
      ) {
        continue;
      }
    }

    const override = derivedOverrides[formula.targetFieldId];
    if (formula.kind === "derived" && isFormulaValue(override)) {
      if (typeof override === formula.resultType) {
        values[formula.targetFieldId] = override;
        derivedValues[formula.targetFieldId] = override;
      }
      continue;
    }

    const result = evaluateFormula(formula, context);
    if (result.status === "error") {
      issues.push({
        category: result.error.category,
        formulaId,
        targetFieldId: formula.targetFieldId,
        message: result.error.message,
      });
      if (inputContext.lists && formula.kind === "derived" && values[formula.targetFieldId] === undefined) {
        const again = evaluateFormula(formula, { ...context, character: { ...context.character, ...failed } });
        if (again.status === "error" && again.error.category !== "reference_not_found") failed[formula.targetFieldId] = Number.NaN;
      }
      continue;
    }
    if (formula.kind === "validation") {
      if (result.value !== true) {
        issues.push({
          category: "validation_failed",
          formulaId,
          targetFieldId: formula.targetFieldId,
          message: `Validation formula ${formulaId} returned false.`,
        });
      }
      continue;
    }

    values[formula.targetFieldId] = result.value;
    if (formula.kind === "default") {
      defaultValues[formula.targetFieldId] = result.value;
    } else {
      derivedValues[formula.targetFieldId] = result.value;
    }
  }

  return {
    status: issues.length > 0 ? "error" : "value",
    context,
    defaultValues,
    derivedValues,
    issues,
  };
}
