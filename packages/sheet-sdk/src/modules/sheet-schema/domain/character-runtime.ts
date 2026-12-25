import {
  characterEvaluationInputs,
  evaluateFormula,
  evaluateFormulaLifecycle,
  readCompiledFormulaArtifact,
  readDerivedOverrides,
  resolveLookups,
  type CompiledFormula,
  type CompiledFormulaArtifact,
  type FormulaLifecyclePhase,
  type FormulaEvaluationContext,
  type FormulaLifecycleResult,
  type FormulaLookupOverrideIssue,
  type FormulaValue,
} from "@skald/formula";
import type { CompiledTemplateCssArtifact } from "@skald/types/schema";
import { readCompiledTemplateCssArtifact } from "./compiled-template-css-artifact";
import { withInputDefaults } from "./input-defaults";

export interface CharacterFormulaRuntime {
  templateVersionId: string;
  artifact: CompiledFormulaArtifact;
  derivedOverrides: Record<string, FormulaValue>;
  styleArtifact?: CompiledTemplateCssArtifact;
  /**
   * The schema's character input defaults (`withSchemaInputDefaults`): an input absent from the
   * data reads its default, so a character saved before the field existed still computes.
   */
  inputDefaults?: Record<string, unknown>;
  /** The same for each List's rows, by List field id: a total reads what the row shows. */
  rowInputDefaults?: Record<string, Record<string, unknown>>;
}

export { buildListRowDerivedOverrideKey } from "@skald/formula";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFormulaValue(value: unknown): value is FormulaValue {
  return (
    typeof value === "number" ||
    typeof value === "string" ||
    typeof value === "boolean"
  );
}

export function readCharacterFormulaRuntime(
  value: unknown,
): CharacterFormulaRuntime | null {
  if (
    !isObject(value) ||
    typeof value.templateVersionId !== "string" ||
    !isObject(value.compiledArtifact)
  ) {
    return null;
  }
  const artifact = readCompiledFormulaArtifact(value.compiledArtifact.formulas);
  if (!artifact) return null;
  const styleArtifact = readCompiledTemplateCssArtifact(
    value.compiledArtifact.styles,
  );
  return {
    templateVersionId: value.templateVersionId,
    artifact,
    derivedOverrides: readDerivedOverrides(value.derivedOverrides),
    ...(styleArtifact ? { styleArtifact } : {}),
  };
}

/**
 * What character-scope formulas read from `data`. Pass every program that will
 * evaluate against these values (`readers`): `nested__<field>__<key>` and
 * `rowValue__<list>__<key>__<match>__<column>` inputs exist only when a reader
 * names them.
 */
export function buildCharacterFormulaValues(
  data: Record<string, unknown>,
  readers: readonly Pick<CompiledFormula, "dependencies">[] = [],
): Record<string, FormulaValue | undefined> {
  const requestedInputs = new Set(readers.flatMap(program => program.dependencies.map(dep => dep.fieldId)));
  const values: Record<string, FormulaValue | undefined> = {};
  for (const [fieldId, value] of Object.entries(data)) {
    if (
      typeof value === "number" ||
      typeof value === "string" ||
      typeof value === "boolean"
    ) {
      values[fieldId] = value;
      continue;
    }
    if (isObject(value)) {
      if (isFormulaValue(value.value)) values[fieldId] = value.value;
      for (const nestedFieldId of ["current", "max", "start"] as const) {
        const nestedValue = value[nestedFieldId];
        if (isFormulaValue(nestedValue)) {
          values[`${fieldId}_${nestedFieldId}`] = nestedValue;
        }
      }
    }
  }

  // Project only requested numeric inputs. Never rely on a row index, or write a
  // mirror into the character. Missing rows and untouched nested numbers are zero.
  for (const id of requestedInputs) {
    const [kind, list, key, match, column, ...extra] = id.split("__");
    const source = data[list];
    if (kind === "nested" && key && match === undefined) {
      values[id] = isObject(source) && typeof source[key] === "number" ? source[key] : 0;
    } else if (kind === "rowValue" && column && !extra.length) {
      const row = Array.isArray(source) ? source.find(r => isObject(r) && r[key] === match) : undefined;
      values[id] = isObject(row) && typeof row[column] === "number" ? row[column] : 0;
    }
  }

  const skills = data.skills;
  if (Array.isArray(skills)) {
    const mythos = skills.find((skill) => {
      if (!isObject(skill)) return false;
      return skill.id === "cthulhu_mythos" || skill.id === "cthulhuMythos";
    });
    if (isObject(mythos) && typeof mythos.value === "number") {
      values.cthulhuMythos = mythos.value;
    }
  }
  // Legacy characters may omit untouched skills; Mythos starts at zero.
  values.cthulhuMythos ??= 0;
  return values;
}

export type CharacterFormulaRuntimeResult = FormulaLifecycleResult & {
  /** Card lookup copies that were present but not used: the template's table was (ADR 0004). */
  lookupIssues: FormulaLookupOverrideIssue[];
};

/**
 * The character-scope formulas over `data`. Lookup tables come from `resolveLookups`: a valid
 * card copy of an overridable table replaces the template's, as in the Bot runtime; the result's
 * `context.lookups` are those tables, for callers that evaluate more formulas against it.
 */
export function evaluateCharacterFormulaRuntime(
  runtime: CharacterFormulaRuntime,
  data: Record<string, unknown>,
  phase: FormulaLifecyclePhase = "runtime",
): CharacterFormulaRuntimeResult {
  const { programs, lists } = characterEvaluationInputs(
    runtime.artifact.programs,
    data,
    (listFieldId) => runtime.rowInputDefaults?.[listFieldId],
  );
  const { lookups, issues } = resolveLookups(runtime.artifact, data);
  return {
    ...evaluateFormulaLifecycle(
      programs,
      runtime.artifact.graph,
      {
        character: buildCharacterFormulaValues(
          withInputDefaults(data, runtime.inputDefaults),
          programs,
        ),
        lookups,
        ...(lists && { lists }),
      },
      runtime.derivedOverrides,
      phase,
    ),
    lookupIssues: issues,
  };
}

/**
 * 目前角色值下所有角色層「預設」公式的結果（例如 SAN 的 `san_start` = POW）。
 *
 * 預設公式只在建立角色時（initialize）填入尚未設定的欄位，所以 `derivedValues`
 * 不含它。需要「現在的預設值是多少」的讀取端（例如 `resource.follow` 的起始值）用這個；
 * 算不出來（執行期版本不符、公式錯誤）的公式不出現在結果裡，不補 0。
 */
export function evaluateCharacterDefaultFormulas(
  runtime: CharacterFormulaRuntime,
  context: FormulaEvaluationContext,
): Record<string, FormulaValue> {
  const defaults: Record<string, FormulaValue> = {};
  for (const program of runtime.artifact.programs) {
    if (program.kind !== "default" || program.location.scope !== "character") {
      continue;
    }
    const result = evaluateFormula(program, context);
    if (result.status === "value") defaults[program.targetFieldId] = result.value;
  }
  return defaults;
}
