import { FORMULA_LANGUAGE, type FormulaSourceDefinition } from "@skald/formula";
import type { Json } from "@skald/types";
import type { Schema, Template } from "@skald/types/schema";
import {
  conditionSuggestFormulaId,
  conditionSuggestTargetId,
  isGeneratedConditionDefinition,
  suggestingItems,
} from "@skald/sheet-sdk/modules/character/conditions";

export type TemplateDraftSource = { [key: string]: Json | undefined; systemRules?: import("@skald/sheet-sdk/modules/systems").TemplateSystemRules };

function isObject(value: Json | undefined): value is TemplateDraftSource {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isFormulaDefinition(value: Json): value is Json & FormulaSourceDefinition {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    typeof value.targetFieldId === "string" &&
    typeof value.source === "string" &&
    isObject(value.location)
  );
}

export function formulaFieldId(path: string): string {
  return path.replace(/[^A-Za-z0-9_-]+/g, "_");
}

function firstFormulaReference(source: string): string | null {
  const match = source.match(/\[([A-Za-z0-9_-]+)\]/);
  return match?.[1] ?? null;
}

export function buildTemplateDraftSource(
  baseSource: TemplateDraftSource,
  schema: Schema,
  template: Template
): TemplateDraftSource {
  const computedFields = Object.values(schema.fields).filter(
    (field) => field.type === "computed"
  );
  const computedFieldIds = new Set(computedFields.map((field) => field.id));
  const listComputedFields = Object.values(schema.fields).flatMap((field) =>
    field.type === "list"
      ? field.rowTemplate.children
          .filter((child) => child.type === "computed")
          .map((child) => ({ listFieldId: field.id, field: child }))
      : [],
  );
  const listComputedKeys = new Set(
    listComputedFields.map(
      ({ listFieldId, field }) => `${listFieldId}:${field.id}`,
    ),
  );
  const schemaComputedDefinitions: FormulaSourceDefinition[] = Object.entries(
    schema.computed ?? {},
  ).map(([path, config]) => ({
    id: `${path.endsWith(".start") ? "default" : "derived"}:schema:${formulaFieldId(path)}`,
    kind: path.endsWith(".start") ? "default" : "derived",
    targetFieldId: formulaFieldId(path),
    source: config.formula.trim(),
    location: { scope: "character" },
  }));
  // conditions 的 items[].suggest：每個項目一條隱藏 derived 公式，不對應任何欄位
  const conditionSuggestDefinitions: FormulaSourceDefinition[] = Object.values(
    schema.fields,
  ).flatMap((field) =>
    field.type === "conditions"
      ? suggestingItems(field).map((item) => ({
          id: conditionSuggestFormulaId(field.id, item.id),
          kind: "derived" as const,
          targetFieldId: conditionSuggestTargetId(field.id, item.id),
          source: item.suggest,
          location: { scope: "character" as const },
        }))
      : [],
  );
  const validationDefinitions: FormulaSourceDefinition[] = (
    schema.validations ?? []
  ).flatMap((validation) => {
    const targetFieldId = firstFormulaReference(validation.rule);
    return targetFieldId
      ? [
          {
            id: `validation:schema:${validation.id}`,
            kind: "validation" as const,
            targetFieldId,
            source: validation.rule.trim(),
            location: { scope: "character" as const },
          },
        ]
      : [];
  });
  const generatedFormulaIds = new Set([
    ...schemaComputedDefinitions.map((definition) => definition.id),
    ...validationDefinitions.map((definition) => definition.id),
    ...conditionSuggestDefinitions.map((definition) => definition.id),
  ]);
  const existingFormulaSource = isObject(baseSource.formulas)
    ? baseSource.formulas
    : {};
  const existingDefinitions = Array.isArray(existingFormulaSource.definitions)
    ? existingFormulaSource.definitions
    : [];
  const retainedDefinitions = existingDefinitions.filter((definition) => {
    if (!isFormulaDefinition(definition)) return true;
    if (generatedFormulaIds.has(definition.id)) return false;
    // 建議公式整批由 schema 重新產生：項目或 suggest 被移除後，舊產物不能留著。
    // 保留前綴下不是產物形狀的定義是手寫的：留給 validator 以明確訊息拒絕，不默默吞掉
    if (isGeneratedConditionDefinition(definition)) return false;
    return !(
      definition.kind === "derived" &&
      ((definition.location.scope === "character" &&
        computedFieldIds.has(definition.targetFieldId)) ||
        (definition.location.scope === "list-row" &&
          typeof definition.location.listFieldId === "string" &&
          listComputedKeys.has(
            `${definition.location.listFieldId}:${definition.targetFieldId}`,
          )))
    );
  });
  const computedDefinitions: FormulaSourceDefinition[] = computedFields
    .filter((field) => field.formula.trim().length > 0)
    .map((field) => ({
      id: `derived:${field.id}`,
      kind: "derived",
      targetFieldId: field.id,
      source: field.formula.trim(),
      location: { scope: "character" },
    }));
  const listComputedDefinitions: FormulaSourceDefinition[] = listComputedFields
    .filter(({ field }) => field.formula.trim().length > 0)
    .map(({ listFieldId, field }) => ({
      id: `derived:${listFieldId}:${field.id}`,
      kind: "derived",
      targetFieldId: field.id,
      source: field.formula.trim(),
      location: { scope: "list-row", listFieldId },
    }));

  return {
    ...baseSource,
    schema: schema as unknown as Json,
    template: template as unknown as Json,
    formulas: {
      ...existingFormulaSource,
      language: FORMULA_LANGUAGE,
      definitions: [
        ...retainedDefinitions,
        ...computedDefinitions,
        ...listComputedDefinitions,
        ...conditionSuggestDefinitions,
        ...schemaComputedDefinitions,
        ...validationDefinitions,
      ] as unknown as Json,
    },
  };
}

type JsonRecord = { [key: string]: Json | undefined };
/** A draft source as the editor holds it. */
export type FormulaDraft = Readonly<JsonRecord>;

export function asRecord(value: Json | undefined): JsonRecord | undefined {
  return isObject(value) ? value : undefined;
}

/**
 * The schema as `buildTemplateDraftSource` reads it, with every value it dereferences checked:
 * a malformed draft is the validators' to report, not a reason to throw here. A computed field
 * with a `formula` string, empty included, owns its formula; one without a `formula` is left out,
 * so a definition written for it stays the formula.
 */
function formulaSchemaView(schema: JsonRecord): Schema | null {
  const fields = asRecord(schema.fields);
  if (!fields) return null;
  const holdsFormula = (field: JsonRecord) => typeof field.formula === "string";
  const view: Record<string, JsonRecord> = {};
  for (const [key, raw] of Object.entries(fields)) {
    const field = asRecord(raw);
    if (!field || typeof field.type !== "string") continue;
    const id = typeof field.id === "string" ? field.id : key;
    if (field.type === "computed") {
      if (holdsFormula(field)) view[key] = { ...field, id };
    } else if (field.type === "list") {
      const rowTemplate = asRecord(field.rowTemplate) ?? {};
      const children = (Array.isArray(rowTemplate.children) ? rowTemplate.children : []).flatMap((rawChild) => {
        const child = asRecord(rawChild);
        if (!child || typeof child.id !== "string" || (child.type === "computed" && !holdsFormula(child))) return [];
        return [child];
      });
      view[key] = { ...field, id, rowTemplate: { ...rowTemplate, children } };
    } else view[key] = { ...field, id };
  }
  const computed = Object.fromEntries(Object.entries(asRecord(schema.computed) ?? {})
    .filter(([, config]) => typeof asRecord(config)?.formula === "string"));
  const validations = (Array.isArray(schema.validations) ? schema.validations : [])
    .filter((rule) => isObject(rule) && typeof rule.id === "string" && typeof rule.rule === "string");
  return { ...schema, fields: view, computed, validations } as unknown as Schema;
}

export function writtenDefinitions(source: FormulaDraft): readonly Json[] {
  const definitions = asRecord(source.formulas)?.definitions;
  return Array.isArray(definitions) ? definitions : [];
}

/**
 * `definitions` as `written` lists them when the same formulas are there: the schema's key order is
 * the database's, not the author's. With one more or one less, the order they were built in.
 */
function inWrittenOrder(definitions: readonly Json[], written: readonly Json[]): Json[] {
  // A definition kept as written is the same object; a regenerated one is found by its id.
  const places = new Map<unknown, number>(written.flatMap((definition, index) => [[definition, index], [asRecord(definition)?.id, index]]));
  const placed = definitions.map((definition) => ({ definition, place: places.get(definition) ?? places.get(asRecord(definition)?.id ?? null) }));
  if (definitions.length !== written.length || placed.some(({ place }) => place === undefined)) return [...definitions];
  return placed.sort((left, right) => left.place! - right.place!).map(({ definition }) => definition);
}

/**
 * The draft with the formulas its schema holds (computed fields with a `formula`, list-row ones, schema
 * validations, conditions suggestions, `schema.computed`) regenerated from the schema, as the Trial
 * does with `buildTemplateDraftSource`: the schema is their one source, so a formula changed or
 * added in the Layout tab is the one Validate compiles. Other definitions stay as written. Returns
 * the same object when nothing changes, and leaves malformed `formulas` for the validator to report.
 * `written` gives the order to keep when the caller has already taken a definition out.
 */
export function withSchemaFormulas<T extends FormulaDraft>(source: T, written: readonly Json[] = writtenDefinitions(source)): T {
  const schema = asRecord(source.schema);
  const template = asRecord(source.template);
  const view = schema && template ? formulaSchemaView(schema) : null;
  if (!view) return source;
  const formulas = asRecord(source.formulas);
  if (source.formulas !== undefined && (!formulas || !Array.isArray(formulas.definitions))) return source;
  const built = buildTemplateDraftSource(source as TemplateDraftSource, view, template as unknown as Template);
  const definitions = inWrittenOrder((asRecord(built.formulas)?.definitions ?? []) as Json[], written);
  if (!formulas) return definitions.length === 0 ? source : { ...source, formulas: { language: FORMULA_LANGUAGE, definitions } };
  return JSON.stringify(definitions) === JSON.stringify(formulas.definitions) ? source : { ...source, formulas: { ...formulas, definitions } };
}
