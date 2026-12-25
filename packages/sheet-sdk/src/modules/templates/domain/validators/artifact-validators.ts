import type { z } from "zod";
import {
  fieldChangeProblem,
  schemaDefinitionSchema,
  templateDefinitionSchema,
} from "@skald/sheet-sdk/modules/sheet-schema";
import type {
  JsonObject,
  TemplateArtifactValidationResult,
  TemplateArtifactValidator,
  TemplateValidationIssue,
} from "@skald/sheet-sdk/modules/sheet-schema";

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function zodIssues(
  root: "schema" | "template",
  result: z.ZodSafeParseResult<unknown>
): TemplateValidationIssue[] {
  if (result.success) return [];
  return result.error.issues.map((issue) => ({
    category: "template",
    code: `${root}_invalid`,
    severity: "error",
    path: [root, ...issue.path.map(String)],
    message: issue.message,
    details: { zodCode: issue.code },
  }));
}

/** views.web 裡每個要指向 schema 欄位的 ID，連同它在 source 中的位置。 */
interface ViewFieldReference {
  fieldId: string;
  path: string[];
}

function collectViewFieldReferences(
  nodes: unknown,
  path: string[],
  found: ViewFieldReference[]
): void {
  if (!Array.isArray(nodes)) return;
  nodes.forEach((node, index) => {
    if (!isObject(node)) return;
    const nodePath = [...path, String(index)];
    if (node.type === "field-ref" && typeof node.fieldId === "string") {
      found.push({ fieldId: node.fieldId, path: [...nodePath, "fieldId"] });
    }
    collectViewFieldReferences(node.children, [...nodePath, "children"], found);
  });
}

/** views.web 內的欄位引用與身分列欄位，都必須存在於 schema.fields。 */
function unknownViewFieldIssues(
  template: {
    views?: {
      web?: {
        header?: { title: string; subtitle?: string[]; portrait?: string };
        children: unknown[];
      };
    };
  },
  fieldIds: ReadonlySet<string>,
  headerOnly = false,
): TemplateValidationIssue[] {
  const web = template.views?.web;
  if (!web) return [];

  const references: ViewFieldReference[] = [];
  const headerPath = ["template", "views", "web", "header"];
  if (web.header) {
    references.push({
      fieldId: web.header.title,
      path: [...headerPath, "title"],
    });
    web.header.subtitle?.forEach((fieldId, index) =>
      references.push({
        fieldId,
        path: [...headerPath, "subtitle", String(index)],
      })
    );
    if (web.header.portrait !== undefined) {
      references.push({
        fieldId: web.header.portrait,
        path: [...headerPath, "portrait"],
      });
    }
  }
  if (!headerOnly) {
    collectViewFieldReferences(
      web.children,
      ["template", "views", "web", "children"],
      references
    );
  }

  return references
    .filter((reference) => !fieldIds.has(reference.fieldId))
    .map((reference) => ({
      category: "template",
      code: "template_view_unknown_field",
      severity: "error",
      path: reference.path,
      message: `${reference.path[3] === "header" ? reference.path.slice(1).join(".") : "views.web"} references field "${reference.fieldId}" which is not defined in the schema.`,
      details: { fieldId: reference.fieldId },
    }));
}

/**
 * The fields `pages` places that the schema does not define. The sheet leaves such a field out without a word, so an
 * author's own tools report it; Publish does not refuse it, since templates already published may have one.
 */
export function findUnknownPageFields(source: JsonObject): TemplateValidationIssue[] {
  if (!isObject(source.schema) || !isObject(source.schema.fields) || !isObject(source.template) || !Array.isArray(source.template.pages)) return [];
  const fields = source.schema.fields;
  const references: ViewFieldReference[] = [];
  source.template.pages.forEach((page, index) => {
    if (isObject(page)) collectViewFieldReferences(page.children, ["template", "pages", String(index), "children"], references);
  });
  return references
    .filter(({ fieldId }) => !Object.hasOwn(fields, fieldId))
    .map(({ fieldId, path }) => ({
      category: "template",
      code: "template_page_unknown_field",
      severity: "error",
      path,
      message: `pages references field "${fieldId}" which is not defined in the schema.`,
      details: { fieldId },
    }));
}

/** Every `id` under a schema, of a field, a list column or a roll form's input. */
function collectIds(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) value.forEach((item) => collectIds(item, into));
  else if (isObject(value)) {
    if (typeof value.id === "string") into.add(value.id);
    Object.values(value).forEach((item) => collectIds(item, into));
  }
}

/**
 * The `@names` a field's roll reads that nothing on the sheet holds. Such a roll fails only when a player makes it,
 * so an author's own tools report it. `@hp_current` reads a part of `hp`.
 */
function findUnknownRollReferences(source: JsonObject): TemplateValidationIssue[] {
  if (!isObject(source.schema) || !isObject(source.schema.fields)) return [];
  const known = new Set(isObject(source.defaultData) ? Object.keys(source.defaultData) : []);
  collectIds(source.schema.fields, known);
  const holds = (name: string) => known.has(name) || [...known].some((id) => name.startsWith(`${id}_`));
  return Object.entries(source.schema.fields).flatMap(([fieldId, field]) => {
    const roll = isObject(field) ? field.roll : undefined;
    const expression = isObject(roll) ? roll.expression : roll;
    if (typeof expression !== "string") return [];
    const names = new Set([...expression.matchAll(/@([\p{L}_][\p{L}\p{N}_]*)/gu)].map(([, name]) => name));
    return [...names].filter((name) => !holds(name)).map((name) => ({
      category: "template" as const,
      code: "roll_unknown_field",
      severity: "error" as const,
      path: ["schema", "fields", fieldId, "roll"],
      message: `the roll reads "@${name}", which is not a field in the schema.`,
      details: { fieldId: name },
    }));
  });
}

/**
 * What a button or a roll is told to change and the sheet cannot. The press or the roll is refused only
 * when a player makes it, so an author's own tools report it. A list row's fields are read too: their
 * changes name the character's fields, never the row's.
 */
function findFieldChangeProblems(source: JsonObject): TemplateValidationIssue[] {
  if (!isObject(source.schema) || !isObject(source.schema.fields)) return [];
  const { fields } = source.schema;
  const issue = (path: string[], message: string): TemplateValidationIssue => ({
    category: "template",
    code: "field_change_invalid",
    severity: "error",
    path,
    message,
  });
  const listIssues = (changes: unknown, path: string[]): TemplateValidationIssue[] => {
    if (changes === undefined) return [];
    if (!Array.isArray(changes)) return [issue(path, "changes is a list")];
    return changes.flatMap((change, index) => {
      const problem = fieldChangeProblem(change, fields);
      return problem ? [issue([...path, String(index)], problem)] : [];
    });
  };
  const fieldIssues = (field: unknown, path: string[]): TemplateValidationIssue[] => {
    if (!isObject(field)) return [];
    const rows = isObject(field.rowTemplate) && Array.isArray(field.rowTemplate.children) ? field.rowTemplate.children : [];
    return [
      ...(field.type !== "action-button" ? []
        : Array.isArray(field.changes) && field.changes.length > 0 ? listIssues(field.changes, [...path, "changes"])
        : [issue([...path, "changes"], 'the button does nothing: it needs a list of "changes"')]),
      ...["roll", "macro", "rowRoll"].flatMap((key) => {
        const roll = field[key];
        return isObject(roll) ? listIssues(roll.changes, [...path, key, "changes"]) : [];
      }),
      ...rows.flatMap((row, index) => fieldIssues(row, [...path, "rowTemplate", "children", String(index)])),
    ];
  };
  // A placement's own roll takes the place of its field's
  const placementIssues = (node: unknown, path: string[]): TemplateValidationIssue[] => {
    if (Array.isArray(node)) return node.flatMap((item, index) => placementIssues(item, [...path, String(index)]));
    if (!isObject(node)) return [];
    if (node.type === "field-ref") return isObject(node.roll) ? listIssues(node.roll.changes, [...path, "roll", "changes"]) : [];
    return Object.entries(node).flatMap(([key, value]) => placementIssues(value, [...path, key]));
  };
  return [
    ...Object.entries(fields).flatMap(([id, field]) => fieldIssues(field, ["schema", "fields", id])),
    ...placementIssues(source.template, ["template"]),
  ];
}

/** Everything the site takes and a sheet then leaves out, refuses or ignores: what an author's own tools report. */
export function findAuthorWarnings(source: JsonObject): Pick<TemplateValidationIssue, "code" | "path" | "message">[] {
  const rollMacros = isObject(source.dsl) ? source.dsl.rollMacros : undefined;
  const macros = isObject(rollMacros) && isObject(rollMacros.macros) ? rollMacros.macros : {};
  return [
    ...findUnknownPageFields(source),
    ...findUnknownRollReferences(source),
    ...findFieldChangeProblems(source),
    ...Object.entries(macros)
      .filter(([, macro]) => isObject(macro) && typeof macro.body === "string" && macro.body.includes(":="))
      .map(([id]) => ({
        code: "macro_write_ignored",
        path: ["dsl", "rollMacros", "macros", id],
        message: 'the sheet does not write what a macro sets with ":="; put it in the roll\'s "changes".',
      })),
  ];
}

/** `Template.header`（照 pages 渲染的範本）的欄位也必須存在於 schema.fields。 */
function unknownHeaderFieldIssues(
  template: { header?: { title?: string; subtitle?: string[]; portrait?: string } },
  fieldIds: ReadonlySet<string>
): TemplateValidationIssue[] {
  const header = template.header;
  if (!header) return [];
  const path = ["template", "header"];
  const references: ViewFieldReference[] = [];
  if (header.title !== undefined) references.push({ fieldId: header.title, path: [...path, "title"] });
  header.subtitle?.forEach((fieldId, index) =>
    references.push({ fieldId, path: [...path, "subtitle", String(index)] })
  );
  if (header.portrait !== undefined) references.push({ fieldId: header.portrait, path: [...path, "portrait"] });
  return references
    .filter((reference) => !fieldIds.has(reference.fieldId))
    .map((reference) => ({
      category: "template",
      code: "template_header_unknown_field",
      severity: "error",
      path: reference.path,
      message: `${reference.path.slice(1).join(".")} references field "${reference.fieldId}" which is not defined in the schema.`,
      details: { fieldId: reference.fieldId },
    }));
}

export function findUnknownHeaderFields(
  template: z.infer<typeof templateDefinitionSchema>,
  fieldIds: ReadonlySet<string>,
): TemplateValidationIssue[] {
  return [
    ...unknownHeaderFieldIssues(template, fieldIds),
    ...unknownViewFieldIssues(template, fieldIds, true),
  ];
}

function invalidPortraitIssues(
  template: z.infer<typeof templateDefinitionSchema>,
  fieldTypes: ReadonlyMap<string, string>,
): TemplateValidationIssue[] {
  const portraits = [
    { fieldId: template.header?.portrait, path: ["template", "header", "portrait"] },
    { fieldId: template.views?.web?.header?.portrait, path: ["template", "views", "web", "header", "portrait"] },
  ];
  return portraits.flatMap(({ fieldId, path }): TemplateValidationIssue[] => {
    if (fieldId === undefined) return [];
    const type = fieldTypes.get(fieldId);
    if (type === undefined || type === "image") return [];
    return [{
      category: "template",
      code: "template_header_portrait_not_image",
      severity: "error",
      path,
      message: `${path.slice(1).join(".")} must reference an image field; "${fieldId}" has type "${type}".`,
      details: { fieldId },
    }];
  });
}

export class TemplateStructureValidator implements TemplateArtifactValidator {
  validate(source: JsonObject): TemplateArtifactValidationResult {
    const issues: TemplateValidationIssue[] = [];
    if (isObject(source.schema)) {
      const result = schemaDefinitionSchema.safeParse(source.schema);
      issues.push(...zodIssues("schema", result));
      if (result.success && Object.keys(result.data.fields).length === 0) {
        issues.push({
          category: "template",
          code: "schema_fields_empty",
          severity: "error",
          path: ["schema", "fields"],
          message: "Template Draft schema must define at least one field.",
        });
      }
    }
    const schema = schemaDefinitionSchema.safeParse(source.schema);
    if (isObject(source.template)) {
      const result = templateDefinitionSchema.safeParse(source.template);
      issues.push(...zodIssues("template", result));
      if (result.success) {
        if (result.data.name.trim().length === 0) {
          issues.push({
            category: "template",
            code: "template_name_empty",
            severity: "error",
            path: ["template", "name"],
            message: "Template Draft name must not be empty.",
          });
        }
        if (!result.data.pages.some((page) => page.children.length > 0)) {
          issues.push({
            category: "template",
            code: "template_content_empty",
            severity: "error",
            path: ["template", "pages"],
            message: "Template Draft must contain at least one page item.",
          });
        }
        if (schema.success) {
          const fields = Object.entries(schema.data.fields);
          const fieldIds = new Set(fields.map(([id]) => id));
          issues.push(...unknownViewFieldIssues(result.data, fieldIds));
          issues.push(...unknownHeaderFieldIssues(result.data, fieldIds));
          issues.push(...invalidPortraitIssues(result.data, new Map(fields.map(([id, field]) => [id, field.type]))));
        }
      }
    }
    return {
      issues,
      compiledArtifact:
        issues.length === 0
          ? { schema: source.schema, template: source.template }
          : {},
      compilerVersions: { structure: "skald/template-structure/v1" },
    };
  }
}
