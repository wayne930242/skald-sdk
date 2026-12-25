import { selectSkillRows, type SkillFilter, type SkillGroup } from "@skald/sheet-sdk/modules/character/ui/play/skills/skill-rows";
import type { SkillsMaster, WeaponItem } from "@skald/types/schema";
import { COC7E_CLASSIC_SLUG, type Coc7eFamilySlug, type LoadedSystem } from "@skald/types/system";
import { buildFormulaContext, evaluateBaseValue, resolveCocSkillItems } from "../coc-default-skills";
import { COC7E_SKILL_RULES } from "../skill-rules";
import { parseSkillId } from "../skill-utils";
import type { WeaponOption } from "../types";
import { readChaseMovement, type ChaseMovement } from "./chase-movement";
import type { DevelopmentSkill } from "./improvement";
import { playSkillValue } from "./skill-value";
import { COC_PLAY_PATHS as paths } from "./paths";
import { isMythosSkill, type SanLossEntry } from "./san-loss";
import { readWeaponMalfunction, resolveWeaponCatalogId, weaponDamageLabel, weaponImpales } from "./weapon-extreme";
import { numeric, readPath, readPlayFlags, readPlayVitals, readSanLossHistory, type PlayVitals } from "./vitals";

export type { PlayVital, PlayVitals } from "./vitals";

interface Names {
  "zh-TW": Readonly<Record<string, string>>;
  en: Readonly<Record<string, string>>;
}

export interface PlayCatalog extends Pick<LoadedSystem, "mappings" | "gameData"> {
  slug: Coc7eFamilySlug;
  schema: Pick<LoadedSystem["schema"], "fields">;
  weapons?: readonly WeaponOption[];
  defaultData?: LoadedSystem["defaultData"];
  /** Already-loaded locale dictionaries; the domain never loads catalogs. */
  labels?: { skill: Names; category: Names };
}

export interface PlaySkillRow {
  id: string;
  names: { "zh-TW": string; en: string };
  category: string;
  categoryNames: { "zh-TW": string; en: string };
  value: number;
  pinned: boolean;
  canImprove: boolean;
  marked: boolean;
  occupation: boolean;
  /** A specialization slot (`art_craft[1]`) the player has not named yet. */
  unnamedSlot?: boolean;
}

export interface PlayWeapon extends Pick<WeaponItem, "id" | "name" | "skill" | "damage" | "range" | "attacks" | "ammo" | "skillValue" | "malfunction"> {
  catalogId?: string;
  impale?: boolean;
}

export interface PlayWeaponRow extends PlayWeapon {
  hitValue?: number;
  damageLabel: string;
  impales: boolean;
}

export interface CocPlayModel {
  vitals: PlayVitals;
  chaseMovement?: ChaseMovement;
  flags: string[];
  skills: PlaySkillRow[];
  /** `skills` and the unnamed specialization slots, for edit mode (where a slot gets its name). */
  editSkills: PlaySkillRow[];
  /** Effective rows, including hidden skills. Use this array for rule plans that write `skills`. */
  skillItems: DevelopmentSkill[];
  weapons: PlayWeaponRow[];
  setupPending: boolean;
  sanLoss: SanLossEntry[];
  mythosShocks: number;
}

function labelsFor(dictionary: Names | undefined, keys: string[], fallback: string) {
  const name = (lang: keyof Names) => keys.map((key) => dictionary?.[lang][key]).find(Boolean) ?? fallback;
  return { "zh-TW": name("zh-TW"), en: name("en") };
}

function isUnnamedSlot(skill: DevelopmentSkill): boolean {
  return parseSkillId(skill.id).isBlankSlot && !skill.specializationName?.trim();
}

function searchText(text: string): string {
  return text.normalize("NFKC").trim().toLowerCase();
}

export function buildPlayModel(data: Record<string, unknown>, catalog: PlayCatalog, effectiveMov: unknown = data.mov): CocPlayModel {
  const master = catalog.gameData.skills as SkillsMaster | undefined;
  const definitions = new Map(master?.skills.map((skill) => [skill.id, skill]));
  const aliases = COC7E_SKILL_RULES[catalog.slug].skillIdAliases;
  const canonical = (id: string) => Object.hasOwn(aliases, id) ? aliases[id] : id;
  const skillsField = catalog.schema.fields?.skills;
  const formulaData = { ...catalog.defaultData, ...data };
  const skillItems: DevelopmentSkill[] = resolveCocSkillItems({
    data: formulaData,
    stored: Array.isArray(data.skills) ? data.skills as DevelopmentSkill[] : undefined,
    defaultSkills: skillsField?.type === "coc-skill-list" ? skillsField.defaultSkills : undefined,
    system: {
      getSkillsMaster: () => master,
      getEraMappingId: (era) => catalog.mappings.eraMappings[era] || era,
      getCategoryMapping: (category) => catalog.mappings.categoryMappings[category] || "other",
    },
  }).map((row) => {
    const def = definitions.get(canonical(parseSkillId(row.id).masterId));
    return def?.canImprove === false || isMythosSkill(row.id)
      ? { ...row, canImprove: false }
      : row;
  });
  const categoryOf = (row: DevelopmentSkill) => {
    if (row.category) return row.category;
    const master = definitions.get(canonical(parseSkillId(row.id).masterId));
    return master ? catalog.mappings.categoryMappings[master.category] ?? master.category : "other";
  };
  const pinnedValue = readPath(data, paths.pinnedSkills);
  const pinned = new Set(Array.isArray(pinnedValue) ? pinnedValue : []);
  const occupational = new Set(Array.isArray(data.occupationalSkills) ? data.occupationalSkills : []);
  const categoryOrder = skillsField?.type === "coc-skill-list" ? skillsField.categories?.map(({ id }) => id) ?? [] : [];
  const order = new Map(categoryOrder.map((id, index) => [id, index]));
  const visibleSkills = skillItems.filter((row) => !row.hiddenByEra && (
    !isUnnamedSlot(row) || playSkillValue(row) !== row.baseValue || row.improved || row.occupational
  ));
  const visibleIds = new Set(visibleSkills.map((row) => row.id));
  const toRow = (row: DevelopmentSkill): PlaySkillRow => {
    const category = categoryOf(row);
    const parsed = parseSkillId(row.id);
    const canImprove = row.canImprove !== false;
    const names = labelsFor(catalog.labels?.skill, [row.name, canonical(parsed.masterId)], row.name || row.id);
    // A specialty the catalog does not name (a slot, 母語, a custom 外語) is the row's only distinction;
    // a catalog specialty saved under its own label keeps the catalog's name in each language.
    const specialty = row.specializationName?.trim();
    if (specialty && specialty !== names["zh-TW"] && specialty !== names.en) {
      names["zh-TW"] = `${names["zh-TW"]} ${specialty}`;
      names.en = `${names.en} ${specialty}`;
    }
    return {
      id: row.id, names, category, categoryNames: labelsFor(catalog.labels?.category, [category], category),
      value: playSkillValue(row), pinned: pinned.has(row.id), canImprove,
      marked: canImprove && row.improved === true,
      occupation: row.id === "credit_rating" || (row.occupational ?? occupational.has(row.id)),
      ...(isUnnamedSlot(row) ? { unnamedSlot: true } : {}),
    };
  };
  const byCategory = (a: PlaySkillRow, b: PlaySkillRow) => (order.get(a.category) ?? order.size) - (order.get(b.category) ?? order.size);
  const editSkills = skillItems.filter((row) => !row.hiddenByEra).map(toRow).sort(byCategory);
  const skills = editSkills.filter((row) => visibleIds.has(row.id));

  const context = buildFormulaContext(formulaData);
  const mythos = skillItems.find((row) => isMythosSkill(row.id));
  context.cthulhuMythos = mythos ? playSkillValue(mythos) : context.cthulhuMythos ?? 0;
  const vitals = readPlayVitals(data, catalog.schema.fields, context);
  const flags = readPlayFlags(data, catalog.schema.fields, catalog.slug, vitals.san.current);

  const era = typeof data.era === "string" ? data.era : "1920s";
  const masterEra = catalog.mappings.eraMappings[era] || era;
  function resolveWeaponSkill(rawId: string): number | undefined {
    if (!rawId) return undefined;
    const id = canonical(rawId);
    const parentId = id.split(":")[0];
    const keys = new Set([id, id.split(":")[1], catalog.labels?.skill.en[id], catalog.labels?.skill["zh-TW"][id]]
      .filter((key): key is string => !!key).map(searchText));
    const match = visibleSkills.find((row) => row.id === id) ?? visibleSkills.find((row) => canonical(row.id) === id)
      ?? visibleSkills.find((row) => parseSkillId(row.id).parentSkillId === parentId &&
        keys.has(searchText(row.specializationName ?? "")));
    if (match) return playSkillValue(match);
    const parent = visibleSkills.find((row) => row.id === parentId);
    if (parent) return playSkillValue(parent);
    const base = definitions.get(id)?.eras[masterEra]?.baseValue ?? definitions.get(parentId)?.eras[masterEra]?.baseValue;
    return base === undefined ? undefined : evaluateBaseValue(base, context);
  }
  const weapons = (Array.isArray(data.weapons) ? data.weapons as PlayWeapon[] : []).map((weapon): PlayWeaponRow => {
    const options = catalog.weapons ?? [];
    const catalogId = resolveWeaponCatalogId(weapon, options);
    return {
      ...weapon, catalogId,
      // the combat tab, play view and print all read this row: one place swaps a legacy price text
      malfunction: readWeaponMalfunction(weapon, catalogId, options),
      // The live skill wins; the stored value stands in only when the skill does not resolve (a legacy
      // import's `skill: ""`), as the template's weapon list reads it
      hitValue: resolveWeaponSkill(weapon.skill) ?? weapon.skillValue,
      damageLabel: weaponDamageLabel(weapon.damage), impales: weaponImpales({ ...weapon, catalogId }),
    };
  });

  return { vitals, flags, skills, editSkills, skillItems, weapons, sanLoss: readSanLossHistory(data),
    chaseMovement: catalog.slug !== COC7E_CLASSIC_SLUG ? readChaseMovement(data, effectiveMov) : undefined,
    setupPending: readPath(data, paths.setupPending) === true,
    mythosShocks: numeric(readPath(data, paths.mythosShocks)) ?? 0 };
}

export type PlaySkillFilter = "all" | "pinned" | "marked" | "occupation";

export type PlaySkillGroup = SkillGroup<PlaySkillRow>;

export const PLAY_SKILL_FILTERS = [
  { id: "all", test: () => true },
  { id: "pinned", test: row => row.pinned },
  { id: "marked", test: row => row.marked },
  { id: "occupation", test: row => row.occupation },
] as const satisfies readonly SkillFilter<PlaySkillRow, PlaySkillFilter>[];

/** Counts are scoped to the search, before applying the active tab. */
export function selectPlaySkills(skills: readonly PlaySkillRow[], query: string, filter: PlaySkillFilter) {
  return selectSkillRows(skills, query, PLAY_SKILL_FILTERS, filter);
}
