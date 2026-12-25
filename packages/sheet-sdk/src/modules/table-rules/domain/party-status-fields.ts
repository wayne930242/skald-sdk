import type { Field, Schema } from "@skald/types/schema";
import type { PartyStatusAccess, PartyStatusMax, PartyStatusSpec } from "./contracts";

type Category = PartyStatusSpec["category"];
type Display = Partial<Pick<PartyStatusSpec, "id" | "label" | "tone">>;

/** Plugins name each field. Looking up its kind validates that declaration, never discovers new ones. */
export class PartyStatusFields {
  readonly specs: PartyStatusSpec[] = [];
  constructor(private readonly schema: Readonly<Schema>) {}

  field<K extends Field["type"]>(id: string, kind: K) {
    const field = this.schema.fields?.[id];
    return field?.id === id && !field.hidden && field.type === kind ? field as Extract<Field, { type: K }> : undefined;
  }

  add(field: Field, category: Category, access: PartyStatusAccess, display: Display = {}) {
    this.specs.push({
      id: field.id, fieldId: field.id, fieldKind: field.type, category,
      label: { catalog: "schema", text: field.label || field.id }, ...display,
      access: field.readonly && access.kind !== "readonly"
        ? { kind: "readonly", reason: "schema", read: { path: access.path } } : access,
    });
  }

  counter(id: string, category: Category, bound?: { max: PartyStatusMax | undefined }, display?: Display) {
    const field = this.field(id, "number");
    if (!field) return;
    const max = bound ? bound.max : PartyStatusFields.literal(field.max);
    const editable = max && (field.min ?? 0) === 0 && (field.step ?? 1) === 1 && (field.format ?? "integer") === "integer";
    this.add(field, category, editable ? { kind: "integer", path: id, max } : {
      kind: "readonly", reason: max ? "schema" : "unbounded", read: { path: id },
    }, display);
  }

  static literal(value: unknown): PartyStatusMax | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? { kind: "literal", value } : undefined;
  }

  scalar(id: string, kind: "toggle" | "text", category: Category) {
    const field = this.field(id, kind);
    if (field) this.add(field, category, { kind: kind === "toggle" ? "boolean" : "text", path: id });
  }

  selection(id: string, category: Category) {
    const field = this.field(id, "multi-select");
    if (!field) return;
    const options = field.options;
    const minSelected = field.minSelected ?? 0;
    const maxSelected = field.maxSelected ?? options?.length;
    if (!options?.length || options.some(o => !o.id || !o.label) || new Set(options.map(o => o.id)).size !== options.length ||
      !Number.isSafeInteger(minSelected) || !Number.isSafeInteger(maxSelected) || minSelected < 0 || minSelected > maxSelected) return;
    this.add(field, category, { kind: "selection", path: id, options, minSelected, maxSelected });
  }
}
