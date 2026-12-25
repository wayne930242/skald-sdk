import type { FateCharacterData } from "../../domain/character";
import { checkFateHarmSwitch } from "../../domain/harm";
import { fateRecord } from "../../domain/normalize";
import { FATE_CUSTOM_OPTION, sameFateOption } from "../../domain/custom";
import { diffFatePresetSelection, FATE_PRESET_AXES, type FatePresetAxis, type FatePresetCatalog, type FatePresetSelection } from "../../domain/presets";
import { projectFateSheet, readFateSheetPreset } from "./sheet-state";

export interface FatePresetDraft {
  selection: FatePresetSelection;
  overrides: Record<string, unknown>;
  /** Definitions for axes the draft sets to `custom` (ADR 0031); the card's own stay for the others. */
  custom?: Partial<Record<FatePresetAxis, unknown>>;
}

/** The card's preset with the draft over it; a draft's definitions join the card's own. */
function draftPreset(data: FateCharacterData, draft: FatePresetDraft) {
  const stored = readFateSheetPreset(data);
  return { ...stored, ...draft, custom: { ...stored.custom, ...draft.custom } };
}

export function previewFatePresetDraft(data: FateCharacterData, catalog: FatePresetCatalog, draft: FatePresetDraft) {
  const current = projectFateSheet(data, catalog);
  const next = projectFateSheet(data, catalog, draftPreset(data, draft));
  // A custom axis whose definition changes counts as a change too.
  const changes = FATE_PRESET_AXES
    .filter(axis => current.rules.selection[axis] !== next.rules.selection[axis]
      || (next.rules.selection[axis] === FATE_CUSTOM_OPTION && !sameFateOption(current.rules[axis], next.rules[axis])))
    .map(axis => ({ axis, from: current.rules.selection[axis], to: next.rules.selection[axis] }));
  const guard = checkFateHarmSwitch(current.harm, next.harm);
  const harm = [...current.harm.active, ...current.harm.inactive];
  const occupiedStress = !sameFateOption(current.rules.stress, next.rules.stress) && harm.some(item => item.kind === "stress");
  const occupiedInjuries = !sameFateOption(current.rules.injuries, next.rules.injuries) &&
    (harm.some(item => item.kind !== "stress") || current.harm.legacyExtraMild !== undefined);
  const currentIds = new Set(current.roster.active.map(s => s.id));
  const nextIds = new Set(next.roster.active.map(s => s.id));
  const goingDormant = next.roster.dormant.filter(s => currentIds.has(s.id));
  const restored = current.roster.dormant.filter(s => nextIds.has(s.id));
  return {
    allowed: guard.ok && !occupiedStress && !occupiedInjuries && next.issues.length === 0,
    guard, occupiedStress, occupiedInjuries, changes, goingDormant, restored, current, next,
  };
}

export function applyFatePresetDraft(
  data: FateCharacterData, catalog: FatePresetCatalog, expectedSelection: FatePresetSelection, draft: FatePresetDraft,
  structural: boolean, expectedPreset?: string,
): FateCharacterData {
  if (!structural) return data;
  const v2 = fateRecord(data.fateV2);
  if (expectedPreset !== undefined && JSON.stringify(v2.preset ?? null) !== expectedPreset) return data;
  const preview = previewFatePresetDraft(data, catalog, draft);
  if (!preview.allowed || diffFatePresetSelection(expectedSelection, preview.current.rules.selection).length) return data;
  const previous = fateRecord(v2.preset);
  const { rules } = preview.next;
  // Only the axes set to `custom` keep a definition: the one the rules now read (not with point overrides in).
  const definitions = draftPreset(data, draft).custom;
  const custom = Object.fromEntries(FATE_PRESET_AXES.filter(axis => rules.selection[axis] === FATE_CUSTOM_OPTION).map(axis => [axis, definitions[axis]]));
  const preset: Record<string, unknown> = {
    ...previous, id: rules.presetId, version: rules.presetVersion,
    selection: { ...fateRecord(previous.selection), ...rules.selection }, overrides: { ...fateRecord(previous.overrides), ...draft.overrides },
  };
  if (Object.keys(custom).length > 0) preset.custom = custom;
  else delete preset.custom;
  return { ...data, fateV2: { ...v2, preset } };
}

export type FateRosterEdit =
  | { kind: "add"; id: string; name: string }
  | { kind: "rename"; id: string; name: string; defaultName?: string }
  | { kind: "rank"; id: string; rank: number | null }
  | { kind: "hide"; id: string; hidden: boolean };

export function editFateRoster(data: FateCharacterData, catalog: FatePresetCatalog, edit: FateRosterEdit, structural: boolean): FateCharacterData {
  if (!structural || !edit.id) return data;
  const current = projectFateSheet(data, catalog);
  const active = current.roster.active.some(s => s.id === edit.id);
  const hidden = current.input.hidden.includes(edit.id);
  const stored = fateRecord(data.skills);
  const rows: unknown[] = Array.isArray(stored.skills) ? stored.skills : [];
  const index = rows.findLastIndex(value => fateRecord(value).id === edit.id);
  let skills: Record<string, unknown>;
  if (edit.kind === "hide") {
    if (edit.hidden ? !active : !hidden) return data;
    const ids: unknown[] = Array.isArray(stored.hiddenSkillIds) ? stored.hiddenSkillIds : [];
    skills = { ...stored, hiddenSkillIds: edit.hidden ? [...ids, edit.id] : ids.filter(id => id !== edit.id) };
  } else if (edit.kind === "add") {
    if (!edit.name.trim() || hidden || index >= 0 || catalog.skillLists.some(list => list.skills.includes(edit.id))) return data;
    const order: unknown[] = Array.isArray(stored.skillOrder) ? stored.skillOrder : [];
    skills = { ...stored, skills: [...rows, { id: edit.id, name: edit.name.trim(), isCustomName: true }], skillOrder: [...order, edit.id] };
  } else {
    if (!active) return data;
    const row: Record<string, unknown> = { ...fateRecord(rows[index]), id: edit.id };
    if (edit.kind === "rename") {
      const name = edit.name.trim();
      if (!name) return data;
      if (!edit.id.startsWith("custom-") && name === edit.defaultName) {
        delete row.name;
        delete row.isCustomName;
      } else {
        Object.assign(row, { name, isCustomName: true });
      }
    } else if (edit.kind === "rank") {
      if (edit.rank === null) {
        if (!Object.hasOwn(row, "level")) return data;
        const copy: Record<string, unknown> = row;
        delete copy.level;
      } else {
        if (!Number.isSafeInteger(edit.rank) || edit.rank < 0) return data;
        Object.assign(row, { level: edit.rank });
      }
    }
    skills = { ...stored, skills: index < 0 ? [...rows, row] : rows.map((value, i) => i === index ? row : value) };
  }
  const next = { ...data, skills };
  return checkFateHarmSwitch(current.harm, projectFateSheet(next, catalog).harm).ok ? next : data;
}

export function editFateGear(data: FateCharacterData, catalog: FatePresetCatalog, field: "weapon" | "armor" | "scaleTierId", value: unknown, editable: boolean) {
  if (!editable) return data;
  const { rules, gear } = projectFateSheet(data, catalog);
  const valid = field === "scaleTierId" ? rules.scale.enabled && (value === "" || typeof value === "string" && rules.scale.tiers.includes(value))
    : rules.ratings.enabled && typeof value === "number" && Number.isSafeInteger(value) && value >= rules.ratings.min && value <= rules.ratings.max;
  if (!valid || gear[field] === value) return data;
  const next = { ...gear, [field]: value };
  if (field === "scaleTierId" && value === "") delete next.scaleTierId;
  return { ...data, fateV2: { ...fateRecord(data.fateV2), gear: next } };
}
