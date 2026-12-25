import { COC7E_CLASSIC_SLUG, type Coc7eFamilySlug } from "@skald/types/system";
import type { SkillItemData } from "../types";
import { assertNonnegativeInteger, parseBoundedDice, totalDice, type BoundedDice, type RollDie } from "@skald/dice";
import { hostRulesOf, type HostSanEdition, type SanOutcomes, type SanRules } from "./edition-rules";
import { COC_PLAY_PATHS as paths } from "./paths";

export const SAN_CHECK_OPTIONS = { canPush: false, bonusDice: 0 } as const;
/** The usual losses, success/failure. */
export const SAN_LOSS_PRESETS = ["0/1D2", "0/1D3", "0/1D6", "1/1D4+1", "1/1D6", "1/1D10", "1D10/1D100"] as const;
export type SanOutcome = "success" | "failure" | "fumble";

export interface SanLossPair {
  success: BoundedDice;
  failure: BoundedDice;
}

export function parseSanLoss(text: string): SanLossPair | null {
  const parts = text.split("/");
  if (parts.length !== 2) return null;
  const success = parseBoundedDice(parts[0]);
  const failure = parseBoundedDice(parts[1]);
  return success && failure && success.min >= 0 && failure.min >= 0 ? { success, failure } : null;
}

/** The Keeper's final point loss, not a dice expression or a missing amount interpreted as zero. */
export function parseBackfillAmount(text: string): number | null {
  const digits = text.trim();
  if (!/^\d+$/.test(digits)) return null;
  const amount = Number(digits);
  return Number.isSafeInteger(amount) ? amount : null;
}

export function resolveSanLoss(pair: SanLossPair, outcome: SanOutcome, rollDie: RollDie): number {
  if (outcome === "fumble") return pair.failure.max;
  return totalDice(pair[outcome], rollDie);
}

/** The losses that count together: a game day, or what another edition counts by. */
export type SanLossScope = "day" | (string & {});
export interface SanLossEntry {
  at: string;
  amount: number;
  /** A card keeps only the entries its counters still hold. */
  scope: SanLossScope;
}

export interface ClassicSanEdition {
  system: typeof COC7E_CLASSIC_SLUG;
  dayStartSan: number;
  indefinite: boolean;
}

export type SanEditionState = ClassicSanEdition | HostSanEdition;

export interface SanState {
  current: number;
  skills: readonly SkillItemData[];
  mythosShocks: number;
  history: readonly SanLossEntry[];
}

export interface SanLossEvent {
  at: string;
  amount: number;
  outcome: SanOutcome | "unrolled";
  mythosSource: boolean;
  /** A past loss already reflected in current SAN; only the tally and consequences are missing. */
  recordOnly?: boolean;
}

export interface SanIntPrompt {
  kind: "int-check";
  system: Coc7eFamilySlug;
  recordOnly?: true;
  /** False if the same event has already awarded Mythos on a cumulative threshold. */
  mythosSource: boolean;
}

export type SanPrompt = SanIntPrompt
  | { kind: "involuntary-action" | "indefinite-insanity" | "lost" }
  | { kind: "bout-of-madness"; duration: "1D10" }
  /** Another edition's own. */
  | { kind: string & {}; duration?: string };

export interface SanWrites {
  [paths.sanCurrent]?: number;
  [paths.sanLoss]?: SanLossEntry[];
  [paths.mythosShocks]?: number;
  [paths.indefinite]?: true;
  [paths.skills]?: SkillItemData[];
  tempInsane?: true;
  permInsane?: true;
  /** Another edition's own statuses. */
  [status: string]: unknown;
}

export interface SanProgress {
  scope: SanLossScope;
  loss: number;
  threshold: number;
}

const CLASSIC_OUTCOMES: SanOutcomes = {
  realised: { writes: { tempInsane: true }, prompt: { kind: "bout-of-madness", duration: "1D10" } },
  lost: { permInsane: true },
};

const isClassic = (edition: SanEditionState): edition is ClassicSanEdition => edition.system === COC7E_CLASSIC_SLUG;

export function sanRules(edition: SanEditionState): SanRules {
  if (!isClassic(edition)) {
    const host = hostRulesOf(edition.system);
    if (!host) throw new Error(`No sanity rules for ${edition.system}`);
    return host.sanRules(edition);
  }
  return {
    scope: "day",
    // The current SAN at the start of this game day, not POW or the post-loss SAN.
    basis: edition.dayStartSan,
    singleLoss: 5,
    immune: false,
    lasting: { active: edition.indefinite, writes: { [paths.indefinite]: true }, prompt: { kind: "indefinite-insanity" } },
  };
}

export function sanLossProgress(edition: SanEditionState, history: readonly SanLossEntry[]): SanProgress {
  const { scope, basis } = sanRules(edition);
  const loss = history.reduce((sum, entry) => sum + (entry.scope === scope ? entry.amount : 0), 0);
  return { scope, loss, threshold: Math.max(1, Math.floor(basis / 5)) };
}

export function isMythosSkill(id: string): boolean {
  return id === "cthulhu_mythos" || id === "cthulhuMythos";
}

export function nextMythosAward(mythosShocks: number): 1 | 5 {
  return mythosShocks >= 1 ? 1 : 5;
}

function awardMythos(writes: SanWrites, state: SanState, current: number, recordOnly = false): number {
  const index = state.skills.findIndex((skill) => isMythosSkill(skill.id));
  const skill = state.skills[index] ?? {
    id: "cthulhu_mythos", name: "cthulhu_mythos", baseValue: 0, category: "knowledge", canImprove: false,
  };
  const before = skill.value ?? (typeof skill.baseValue === "number" ? skill.baseValue : 0);
  const value = Math.min(99, before + nextMythosAward(state.mythosShocks));
  const skills = [...state.skills];
  skills[index < 0 ? skills.length : index] = { ...skill, value };
  writes[paths.skills] = skills;
  writes[paths.mythosShocks] = state.mythosShocks + 1;
  if (recordOnly) return current;
  const capped = Math.min(current, Math.max(0, 99 - value));
  if (capped < current) writes[paths.sanCurrent] = capped;
  return capped;
}

function lostPlan(system: Coc7eFamilySlug, writes: SanWrites) {
  Object.assign(writes, (hostRulesOf(system)?.outcomes ?? CLASSIC_OUTCOMES).lost);
  return { writes, prompts: [{ kind: "lost" } satisfies SanPrompt] };
}

export interface SanPlan {
  writes: SanWrites;
  prompts: SanPrompt[];
}

export interface SanLossPlan extends SanPlan {
  /** Points actually deducted by the event, before any increase in Mythos. */
  amount: number;
  progress: SanProgress;
  singleLossThreshold: number;
}

export function planSanLoss(edition: SanEditionState, state: SanState, event: SanLossEvent): SanLossPlan {
  assertNonnegativeInteger(event.amount, "SAN loss");
  const { singleLoss: singleLossThreshold, immune, lasting } = sanRules(edition);
  // Classic reconstructs day-start SAN as current + tracked losses. Include the one already deducted.
  const progress = sanLossProgress(isClassic(edition) && event.recordOnly
    ? { ...edition, dayStartSan: edition.dayStartSan + event.amount } : edition, state.history);
  const writes: SanWrites = {};
  const prompts: SanPrompt[] = [];
  const amount = event.recordOnly ? event.amount : immune ? 0 : Math.min(state.current, event.amount);
  const preview = { amount, progress: { ...progress, loss: progress.loss + amount }, singleLossThreshold };
  if (!event.recordOnly && immune && state.current > 0) return { ...preview, writes, prompts };

  const current = event.recordOnly ? state.current : state.current - amount;
  if (amount > 0) {
    if (!event.recordOnly) writes[paths.sanCurrent] = current;
    writes[paths.sanLoss] = [...state.history, { at: event.at, amount, scope: progress.scope }];
  }
  if (current === 0) return { ...preview, ...lostPlan(edition.system, writes) };

  const cumulative = amount > 0 && !lasting.active && preview.progress.loss >= progress.threshold;
  if (cumulative) {
    Object.assign(writes, lasting.writes);
    prompts.push(lasting.prompt);
    if (event.mythosSource && awardMythos(writes, state, current, event.recordOnly) === 0) {
      return { ...preview, ...lostPlan(edition.system, writes) };
    }
  }
  if (event.outcome === "failure" || event.outcome === "fumble" || amount > 0) prompts.unshift({ kind: "involuntary-action" });
  if (amount >= singleLossThreshold) {
    prompts.push({ kind: "int-check", system: edition.system, mythosSource: event.mythosSource && !cumulative,
      ...(event.recordOnly && { recordOnly: true }) });
  }
  return { ...preview, writes, prompts };
}

export function planSanIntResult(
  prompt: Omit<SanIntPrompt, "kind">,
  state: SanState,
  success: boolean,
): SanPlan {
  const writes: SanWrites = {};
  if (!success || state.current === 0) return { writes, prompts: [] };
  if (prompt.mythosSource && awardMythos(writes, state, state.current, prompt.recordOnly) === 0) {
    return lostPlan(prompt.system, writes);
  }
  const { realised } = hostRulesOf(prompt.system)?.outcomes ?? CLASSIC_OUTCOMES;
  return { writes: Object.assign(writes, realised.writes), prompts: [realised.prompt] };
}
