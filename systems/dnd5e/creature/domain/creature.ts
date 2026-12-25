import { z } from "zod";
import { validateDiceExpression } from "@skald/dice";
import { DND_CREATURE_DATA_KEY } from "../data-key";

export { DND_CREATURE_DATA_KEY, hasDndCreature } from "../data-key";

/** The built-in creature catalog: the SRD 5.2.1 creature index. */
export const DND_SRD_CATALOG_ID = "dnd5e-2024-srd";

export const MAX_NOTES = 1000;
export const MAX_CONDITIONS = 20;
const MAX_HP = 100_000;

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);

/**
 * A D&D creature card (a GM's NPC from the bestiary): a reference to the SRD stat block plus the
 * state the table tracks. The stat block's numbers and text are read from the public corpus on
 * each reader's device, in their locale; nothing from it is stored.
 */
export const dndCreatureSchema = z.strictObject({
  version: z.literal(1),
  source: z.strictObject({ ref: z.string().regex(/^creature:[a-z0-9]+(?:-[a-z0-9]+)*$/).max(90) }),
  /** Damage taken. */
  damage: z.number().int().min(0).max(MAX_HP),
  /** Temporary hit points. */
  temp: z.number().int().min(0).max(MAX_HP),
  /** The GM's maximum (rolled hit points, or a tougher one); the stat block's average otherwise. */
  maxOverride: z.number().int().min(1).max(MAX_HP).optional(),
  /** Condition ids of the corpus (`condition:<id>`). */
  conditions: z.array(slug).max(MAX_CONDITIONS),
  notes: z.string().max(MAX_NOTES).optional(),
});
export type DndCreature = z.infer<typeof dndCreatureSchema>;

/** The data a new table character gets as the catalog creature `entryId`. */
export function dndCreatureData(entryId: string): Record<string, unknown> {
  const card: DndCreature = { version: 1, source: { ref: `creature:${entryId}` }, damage: 0, temp: 0, conditions: [] };
  return { [DND_CREATURE_DATA_KEY]: dndCreatureSchema.parse(card) };
}

export function parseDndCreature(raw: unknown): DndCreature | null {
  const parsed = dndCreatureSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export interface CreatureHitPoints {
  /** Null when the stat block has no average (`hp.special`) and the GM set no maximum. */
  max: number | null;
  current: number | null;
  temp: number;
  /** The stat block's own text when it prints no average. */
  special?: string;
}

/** Current = (the GM's maximum, else the stat block's average) − damage, never below 0. */
export function creatureHitPoints(meta: Record<string, unknown>, card: DndCreature): CreatureHitPoints {
  const hp = meta.hp && typeof meta.hp === "object" ? (meta.hp as Record<string, unknown>) : {};
  const average = typeof hp.average === "number" ? hp.average : null;
  const special = typeof hp.special === "string" ? hp.special : undefined;
  const max = card.maxOverride ?? average;
  return {
    max,
    current: max === null ? null : Math.max(0, max - card.damage),
    temp: card.temp,
    ...(special && { special }),
  };
}

/** Damage spends temporary hit points first; the rest is damage taken, capped at the maximum. */
export function applyDamage(card: DndCreature, amount: number, max: number | null): DndCreature {
  if (!Number.isInteger(amount) || amount <= 0) return card;
  const fromTemp = Math.min(card.temp, amount);
  const rest = amount - fromTemp;
  const damage = Math.min(max ?? MAX_HP, card.damage + rest);
  return { ...card, temp: card.temp - fromTemp, damage };
}

export function applyHealing(card: DndCreature, amount: number): DndCreature {
  if (!Number.isInteger(amount) || amount <= 0) return card;
  return { ...card, damage: Math.max(0, card.damage - amount) };
}

export function toggleCondition(card: DndCreature, id: string): DndCreature {
  const has = card.conditions.includes(id);
  return { ...card, conditions: has ? card.conditions.filter((item) => item !== id) : [...card.conditions, id] };
}

/** What a stat block's roll tag rolls: a d20 Test with a modifier, or a dice expression. */
export type CreatureRoll =
  | { kind: "d20"; mod: number }
  | { kind: "dice"; expression: string }
  | { kind: "recharge"; expression: "1d6"; min: number };

/**
 * The roll of a stat block tag: `{@hit 4}` → a d20 Test +4; `{@damage 1d6 + 2}` and `{@dice 2d8}`
 * → that expression; `{@recharge 5}` → 1d6 that recharges on 5–6. Null for anything else, or text
 * that is not a valid dice expression (a prompt, a formula in words).
 */
export function creatureRollOf(tag: string, args: readonly string[]): CreatureRoll | null {
  const first = (args[0] ?? "").trim();
  switch (tag) {
    case "hit": {
      if (!/^[+-]?\d+$/.test(first)) return null;
      return { kind: "d20", mod: Number(first) };
    }
    case "damage":
    case "dice": {
      const expression = first.replace(/\s+/g, "");
      if (!/^[\dd+\-]+$/i.test(expression) || !/\d+d\d+/i.test(expression)) return null;
      return validateDiceExpression(expression).valid ? { kind: "dice", expression } : null;
    }
    case "recharge": {
      const min = first ? Number(first) : 6;
      return Number.isInteger(min) && min >= 2 && min <= 6 ? { kind: "recharge", expression: "1d6", min } : null;
    }
    default:
      return null;
  }
}

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

export const abilityModifier = (score: number) => Math.floor((score - 10) / 2);

function bonus(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^[+-]?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

/** An ability's check and save modifiers: the stat block's save where it lists one, else the ability modifier. */
export function abilityRolls(meta: Record<string, unknown>, ability: Ability): { score: number | null; check: number; save: number } {
  const abilities = meta.abilities && typeof meta.abilities === "object" ? (meta.abilities as Record<string, unknown>) : {};
  const score = typeof abilities[ability] === "number" ? (abilities[ability] as number) : null;
  const check = score === null ? 0 : abilityModifier(score);
  const saves = meta.save && typeof meta.save === "object" ? (meta.save as Record<string, unknown>) : {};
  return { score, check, save: bonus(saves[ability]) ?? check };
}

/** The initiative modifier: the stat block's, else Dexterity's. */
export function initiativeOf(meta: Record<string, unknown>): number {
  return bonus(meta.initiative) ?? abilityRolls(meta, "dex").check;
}

/** The stat block's skills with their bonuses (`stealth: "+6"`). */
export function skillsOf(meta: Record<string, unknown>): { skill: string; mod: number }[] {
  const skills = meta.skill && typeof meta.skill === "object" ? (meta.skill as Record<string, unknown>) : {};
  return Object.entries(skills).flatMap(([skill, value]) => {
    const mod = bonus(value);
    return mod === null ? [] : [{ skill, mod }];
  });
}

/** The armor class as the stat block prints its first value. */
export function armorClassOf(meta: Record<string, unknown>): string {
  const first = Array.isArray(meta.ac) ? meta.ac[0] : meta.ac;
  if (typeof first === "number") return String(first);
  if (first && typeof first === "object") {
    const value = (first as Record<string, unknown>).ac ?? (first as Record<string, unknown>).special;
    return value === undefined ? "" : String(value);
  }
  return "";
}
