// modules/rolls/domain/adjust-roll.ts
//
// Changing a finished plain roll: a +2 or −2, or "treat it as a 10+". The person who rolled posts
// a NEW message with the same faces and the new total and tier; the roll itself is never edited,
// and the audience is always the roll's own.
import type { RollAdjustment, RollChangeGiver, RollRulesDefinition, RollStanding, SimpleDiceRoll, SuccessLevel } from "@skald/dice";
import type { FollowUpWho } from "./post-roll";
import { entryDelivery, type RollPanelEntry } from "./roll-panel";
import { evaluateWithDSLRules, extractDiceNotation, simpleRollNotation } from "./roll-result-format";
import { gradesFromTotal } from "./simple-roll-extras";

/** A plain roll's message that changes an earlier roll. */
export type AdjustmentRoll = SimpleDiceRoll & { adjustment: RollAdjustment };

/**
 * Add to the total, or treat the roll as a tier. A treatment fixes the result: a later amount
 * moves the total and keeps the tier, and only another treatment changes it. Without one, an
 * amount grades the new total.
 */
type RollChange =
  | { readonly by: number; readonly treatAs?: never }
  | { readonly treatAs: SuccessLevel; readonly by?: never };

/** One change, with the chat title of its message (「送上禮物 +2」) and who gave it, when not the roller. */
export type RollAdjustmentChange = RollChange & { readonly label: string; readonly giver?: RollChangeGiver };

/** A change the desk applied to one of its results. */
export interface AppliedAdjustment {
  /** `DiceRoll.id` of its chat message. */
  readonly id: string;
  readonly change: RollAdjustmentChange;
  readonly before: RollStanding;
  readonly after: RollStanding;
}

/** The one change on its way to chat, or waiting to be sent again with the same message. */
export interface PendingAdjustment {
  readonly change: RollAdjustmentChange;
  /**
   * The built message. Sent again as this same object: the chat keys a roll's row by it, so a send
   * that landed unheard is not posted twice.
   */
  readonly roll: AdjustmentRoll;
  /** False: chat did not take it, and it waits to be sent again. */
  readonly sending: boolean;
}

/**
 * What the desk knows of one result's changes. The entry itself stays as rolled. It follows the
 * chat: a change counts once its message is stored, however the desk hears of it, and stops
 * counting when the message is discarded or deleted.
 */
export interface RollAdjustments {
  readonly original: RollStanding;
  readonly applied: readonly AppliedAdjustment[];
  readonly pending?: PendingAdjustment;
  /** Messages of changes taken back with a deletion. The chat may still hold some, attached to nothing. */
  readonly dropped?: readonly string[];
}

/**
 * What a request to change a roll came to.
 * - `applied`: the desk counts it, and chat has it when the roll itself is in chat.
 * - `unsent`: chat did not take it; nothing counts yet, and the same change sends the same message again.
 * - `busy`: a change of this roll is being sent, or a different one waits to be sent again.
 * - `unavailable`: the roll left the desk, is someone else's, or is not in chat yet.
 */
export type RollAdjustmentOutcome = "applied" | "unsent" | "busy" | "unavailable";

/** The key of `RollAdjustments` in a result's follow-up state. */
export const ADJUSTMENTS_KEY = "adjustments";

/** A result's changes, from its follow-up state on the desk; undefined before the first one. */
export function rollAdjustments(state: Readonly<Record<string, unknown>> | undefined): RollAdjustments | undefined {
  // SAFETY: only `announceAdjustment` writes this key, always as RollAdjustments, and it never leaves memory.
  return state?.[ADJUSTMENTS_KEY] as RollAdjustments | undefined;
}

/** What the roll counts as after every applied change. */
export function effectiveStanding({ original, applied }: RollAdjustments): RollStanding {
  return applied.at(-1)?.after ?? original;
}

export function sameAdjustment(a: RollAdjustmentChange, b: RollAdjustmentChange): boolean {
  return a.label === b.label && a.by === b.by && a.treatAs === b.treatAs
    && a.giver?.kind === b.giver?.kind && a.giver?.id === b.giver?.id;
}

export function sameStanding(a: RollStanding, b: RollStanding): boolean {
  return a.total === b.total && a.successLevel === b.successLevel && a.tierFixed === b.tierFixed;
}

/** What a roll counts as after the change this message makes. */
export function standingAfter({ total, successLevel, adjustment }: AdjustmentRoll): RollStanding {
  return {
    total,
    ...(successLevel !== undefined && { successLevel }),
    ...((adjustment.treatAs !== undefined || adjustment.before.tierFixed) && { tierFixed: true }),
  };
}

/**
 * The record once chat holds this change's message. The same message counts once, whether the
 * send's answer, the realtime echo or a refetch tells of it, and also when the desk had given it
 * up. One that does not start from what the roll counts as is not attached in chat either: ignored.
 */
export function withStoredAdjustment(record: RollAdjustments, stored: AdjustmentRoll): RollAdjustments {
  const { applied, pending, ...rest } = record;
  if (rest.dropped?.includes(stored.id) || applied.some((step) => step.id === stored.id)) return record;
  const own = pending?.roll.id === stored.id;
  if (!own && (pending || !sameStanding(effectiveStanding(record), stored.adjustment.before))) return record;
  const { before, by, treatAs, giver } = stored.adjustment;
  const about = { label: stored.label ?? "", ...(giver && { giver }) };
  const change: RollAdjustmentChange = own ? pending.change : treatAs !== undefined ? { ...about, treatAs } : { ...about, by };
  return { ...rest, applied: [...applied, { id: stored.id, change, before, after: standingAfter(stored) }] };
}

/** The record once a send of this message failed; unchanged when chat had it after all. */
export function withUnsentAdjustment(record: RollAdjustments, id: string): RollAdjustments {
  const { pending } = record;
  return pending?.roll.id === id ? { ...record, pending: { ...pending, sending: false } } : record;
}

/**
 * The record without a change whose message was discarded or deleted. The changes built on it go
 * too: the chat no longer attaches them, as they start from a result the roll does not have.
 */
export function withoutAdjustment(record: RollAdjustments, id: string): RollAdjustments {
  const { applied, pending, ...rest } = record;
  const index = applied.findIndex((step) => step.id === id);
  if (index < 0) return pending?.roll.id === id ? { ...rest, applied } : record;
  const lost = applied.slice(index).map((step) => step.id);
  return {
    ...rest,
    applied: applied.slice(0, index),
    dropped: [...(rest.dropped ?? []), ...lost, ...(pending ? [pending.roll.id] : [])],
  };
}

type AdjustableEntry = RollPanelEntry & { notation: string };

/** A plain roll whose total is its dice plus a number: not a check, a pool or a result read from the faces. */
export function isAdjustableRoll(entry: RollPanelEntry): entry is AdjustableEntry {
  return (
    !!entry.notation &&
    entry.rolls.length > 0 &&
    entry.targetValue === undefined &&
    !entry.tensDice?.length &&
    !entry.pool &&
    !entry.successPool &&
    !entry.faceResult &&
    !entry.labelIsResult
  );
}

/** The account's own roll, and one that chat already shows or never will (rolled away from a table). */
export function mayAdjustRoll(entry: RollPanelEntry, userId: string | null, inSession: boolean): boolean {
  if ((entry.rollerId ?? null) !== userId) return false;
  if (entry.sentToChat) return inSession;
  return !entry.sending && !entry.unsent && entryDelivery(entry) === "accepted";
}

function assertAdjustable(entry: RollPanelEntry): asserts entry is AdjustableEntry {
  if (!isAdjustableRoll(entry)) throw new Error("Only a plain dice roll can be adjusted");
}

/** The chat notation of the roll's dice at this total: same dice, the rest as the modifier. */
function notationAt(original: AdjustableEntry, total: number): string {
  return simpleRollNotation(extractDiceNotation(original.notation).toLowerCase(), original.rolls, total);
}

/** The expression with its rule named; a rule other than the default is always chosen by prefix. */
function ruledExpression(original: RollPanelEntry, notation: string, rules: RollRulesDefinition | undefined): string {
  return original.ruleId && original.ruleId !== rules?.default ? `${original.ruleId}:${notation}` : notation;
}

/** The rule that grades the roll, decided as its chat row was: by the dice it really rolled (`2d6+1d4` is off a 2d6 ladder). */
function gradingRule(original: AdjustableEntry, rules: RollRulesDefinition | undefined) {
  const rolled = ruledExpression(original, extractDiceNotation(original.notation).toLowerCase(), rules);
  const graded = gradesFromTotal(rules, rolled, notationAt(original, original.total));
  return graded ? rules?.rules[graded.ruleId] : undefined;
}

function standingAt(original: AdjustableEntry, total: number, rules: RollRulesDefinition | undefined): RollStanding {
  const level = gradingRule(original, rules)
    ? evaluateWithDSLRules(total, 0, ruledExpression(original, notationAt(original, total), rules), rules)?.id
    : undefined;
  return { total, ...(level !== undefined && { successLevel: level }) };
}

/** What the desk's result counted as when it was rolled, graded as its chat row was. */
export function rollStanding(entry: RollPanelEntry, rules: RollRulesDefinition | undefined): RollStanding {
  if (entry.successLevel !== undefined || !isAdjustableRoll(entry)) {
    return { total: entry.total, ...(entry.successLevel !== undefined && { successLevel: entry.successLevel }) };
  }
  return standingAt(entry, entry.total, rules);
}

/**
 * What the roll counts as after one more change. Throws for a roll that cannot be changed, a tier
 * its rules do not name, and an amount that is not a whole number other than 0.
 */
export function adjustRoll(
  original: RollPanelEntry,
  before: RollStanding,
  change: RollChange,
  rules: RollRulesDefinition | undefined,
): RollStanding {
  assertAdjustable(original);
  if (change.treatAs !== undefined) {
    const rule = gradingRule(original, rules);
    if (!rule || !("successLevels" in rule) || !rule.successLevels.some((level) => level.id === change.treatAs)) {
      throw new Error(`This roll has no result tier "${change.treatAs}"`);
    }
    return { total: before.total, successLevel: change.treatAs, tierFixed: true };
  }
  if (!Number.isSafeInteger(change.by) || change.by === 0) throw new Error("An adjustment adds a whole number other than 0");
  const total = before.total + change.by;
  return before.tierFixed ? { ...before, total } : standingAt(original, total, rules);
}

export interface BuildRollAdjustmentInput {
  readonly id: string;
  readonly timestamp: Date;
  readonly original: RollPanelEntry;
  readonly change: RollAdjustmentChange;
  readonly rules: RollRulesDefinition | undefined;
  readonly who: FollowUpWho & { onBehalf?: true };
  /** What the roll counts as now, when an earlier change was applied; absent: as rolled. */
  readonly before?: RollStanding;
}

/** The message of one change: the original's faces and audience, the new total and tier. */
export function buildRollAdjustment({
  id,
  timestamp,
  original,
  change,
  rules,
  who,
  before = rollStanding(original, rules),
}: BuildRollAdjustmentInput): AdjustmentRoll {
  assertAdjustable(original);
  const { total, successLevel } = adjustRoll(original, before, change, rules);
  const link = { rollId: original.id, before, ...(change.giver && { giver: change.giver }) };
  const adjustment: RollAdjustment =
    change.treatAs !== undefined ? { ...link, treatAs: change.treatAs } : { ...link, by: change.by };
  return {
    ...who,
    id,
    timestamp,
    visibility: original.visibility,
    type: "simple",
    notation: notationAt(original, total),
    rolls: [...original.rolls],
    total,
    label: change.label,
    ...(successLevel !== undefined && { successLevel }),
    adjustment,
  };
}
