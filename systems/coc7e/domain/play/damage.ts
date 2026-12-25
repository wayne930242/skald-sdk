import { assertNonnegativeInteger } from "@skald/dice";
import { COC_PLAY_PATHS as paths } from "./paths";

export interface HpState {
  current: number;
  /** Effective maximum, already doubled if Pulp HP is enabled. */
  max: number;
  majorWound: boolean;
  unconscious: boolean;
  dying: boolean;
}

export interface HpWrites {
  [paths.hpCurrent]?: number;
  majorWound?: boolean;
  unconscious?: boolean;
  dying?: boolean;
}

export type DamagePrompt = { kind: "major-wound-con" } | { kind: "dying-con"; interval: "round" };

export interface DamagePlan {
  amount: number;
  majorWoundThreshold: number;
  writes: HpWrites;
  prompts: DamagePrompt[];
}

export interface DamageOptions {
  /**
   * False when the Keeper rules that a hit of half max HP or more is not a major wound (the HP
   * sheet's 勾選重傷): no wound is marked, so HP 0 then only knocks out.
   */
  markMajorWound?: boolean;
}

/** `damage` is the loss after the host has applied armor, if any. */
export function planDamage(hp: HpState, damage: number, { markMajorWound = true }: DamageOptions = {}): DamagePlan {
  assertNonnegativeInteger(damage, "damage");
  const majorWoundThreshold = Math.floor(hp.max / 2);
  const amount = Math.min(hp.current, damage);
  const result: DamagePlan = { amount, majorWoundThreshold, writes: {}, prompts: [] };
  if (damage === 0) return result;

  const woundFromHit = markMajorWound && damage >= majorWoundThreshold;
  const current = hp.current - amount;
  if (amount > 0) result.writes[paths.hpCurrent] = current;
  if (woundFromHit) {
    if (!hp.majorWound) result.writes.majorWound = true;
    result.prompts.push({ kind: "major-wound-con" });
  }
  if (current === 0) {
    if (!hp.unconscious) result.writes.unconscious = true;
    if ((hp.majorWound || woundFromHit) && !hp.dying) {
      result.writes.dying = true;
      result.prompts.push({ kind: "dying-con", interval: "round" });
    }
  }
  return result;
}

export function planMajorWoundConResult(success: boolean): HpWrites {
  return success ? {} : { unconscious: true };
}

export type HealingKind = "ordinary" | "major-wound-recovery" | "medicine-after-stabilization";

/**
 * Which healing the HP sheet's 回復 applies: Medicine on a dying character once First Aid has
 * stabilized them, the major wound recovery while a wound is marked, else ordinary healing. Null while dying and not stabilized: only First Aid helps,
 * and it restores no HP.
 */
export function healingKindFor(hp: Pick<HpState, "dying" | "majorWound">, stabilized: boolean): HealingKind | null {
  if (hp.dying) return stabilized ? "medicine-after-stabilization" : null;
  return hp.majorWound ? "major-wound-recovery" : "ordinary";
}

/** First aid stabilizes a dying character; it does not itself restore HP. */
export function planHealing(hp: HpState, healing: number, kind: HealingKind = "ordinary") {
  assertNonnegativeInteger(healing, "healing");
  const amount = hp.dying && kind !== "medicine-after-stabilization"
    ? 0
    : Math.min(healing, Math.max(0, hp.max - hp.current));
  if (amount === 0) return { amount, writes: {} as HpWrites };

  const current = hp.current + amount;
  const writes: HpWrites = { [paths.hpCurrent]: current };
  if (hp.dying) writes.dying = false;
  if (hp.majorWound && kind === "major-wound-recovery" && current >= hp.max / 2) writes.majorWound = false;
  if (hp.unconscious && hp.current === 0 && !hp.majorWound) writes.unconscious = false;
  return { amount, writes };
}
