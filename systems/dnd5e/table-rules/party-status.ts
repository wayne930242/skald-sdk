import { PartyStatusFields, type TablePartyStatus } from "@skald/sheet-sdk/modules/table-rules";
import { hasDndCreature } from "../creature/data-key";

export const dndPartyStatus: TablePartyStatus = (schema, data) => {
  // A bestiary NPC's card keeps its own hit points: the player fields would show defaults (R4).
  // Without a party status it shows no rows.
  if (hasDndCreature(data)) return [];
  const fields = new PartyStatusFields(schema);
  const hp = fields.field("hp", "resource");
  const path = "hp.current";
  if (hp && (hp.current ?? path) === path) {
    const max = hp.max;
    const supported = PartyStatusFields.literal(max) || (typeof max === "object" && max?.from === "hpMax" && fields.field("hpMax", "computed"));
    fields.add(hp, "vital", supported ? { kind: "integer", path, max: { kind: "vital", fieldId: hp.id } }
      : { kind: "readonly", reason: "unbounded", read: { path } });
  }
  fields.counter("exhaustion", "status");
  fields.selection("conditions", "status");
  fields.scalar("heroicInspiration", "toggle", "resource");
  fields.scalar("concentration", "text", "status");

  const temp = fields.field("hpTemp", "number");
  if (temp) fields.add(temp, "vital", { kind: "readonly", reason: "unbounded", read: { path: temp.id } });
  for (const id of ["deathSuccesses", "deathFailures"]) {
    const field = fields.field(id, "checkbox-track");
    if (field && (field.valuePath ?? id) === id) fields.add(field, "status", { kind: "readonly", reason: "engine", read: { path: id } });
  }
  const spent = fields.field("hitDiceSpent", "number");
  if (spent && fields.field("hitDiceMax", "computed")) {
    // A multiclass sheet spends from separate pools (and can override the shared maximum).
    // Setting a top-level total there would rewrite the starting class's spent dice only.
    if (Array.isArray(data.multiclass) && data.multiclass.length) {
      fields.add(spent, "resource", { kind: "readonly", reason: "engine", read: { path: spent.id } });
    } else fields.counter(spent.id, "resource", { max: { kind: "derived", fieldId: "hitDiceMax" } });
  }
  for (let level = 1; level <= 9; level++) {
    const used = fields.field(`slot${level}Used`, "number");
    const total = fields.field(`slot${level}Total`, "number");
    if (used && total) fields.counter(used.id, "resource", { max: { kind: "field", fieldId: total.id } }, {
      label: { catalog: "schema", text: `{{i18n:field.slotLevel.${level}}}, ${used.label || used.id}` },
    });
  }
  if (fields.field("pactSlots", "number")) fields.counter("pactUsed", "resource", { max: { kind: "field", fieldId: "pactSlots" } });
  return fields.specs;
};
