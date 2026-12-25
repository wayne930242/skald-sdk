// modules/rolls/domain/roll-follow-ups.ts
//
// A push, a Luck spend or an adjustment is its own chat message (its own row, its own
// visibility) that names the roll it follows. The chat draws it attached under that roll's
// card when the roll is among the loaded messages.
import type { ChatMessage, DiceRoll, RollChangeGiver, RollStanding, SimpleDiceRoll } from "@skald/dice";
import { sameStanding, standingAfter, type AdjustmentRoll } from "./adjust-roll";
import { isFollowUp, isSuccessPoolPush } from "./roll-card-model";
import { simpleRollNotation } from "./roll-result-format";

/** The database's unique index: one push per roll, one Luck spend per starting level */
const FOLLOW_UP_ONCE_INDEX = "table_messages_roll_follow_up_once";

/**
 * Whether a failed send was the database refusing a follow-up that was already posted
 * (the same roll pushed from another tab or from Discord). Retrying cannot succeed, and
 * the roll was pushed, so the web says so instead of reporting a generic failure.
 */
export function isFollowUpAlreadyPosted(failure: { code?: string; error?: string }): boolean {
  return failure.code === "23505" && (failure.error ?? "").includes(FOLLOW_UP_ONCE_INDEX);
}

function isAdjustment(roll: DiceRoll): roll is AdjustmentRoll {
  return roll.type === "simple" && roll.adjustment !== undefined;
}

/** The roll's dice without its modifier, as the chat writes them (`2d6`, `3d6kh2`). */
function diceOf({ notation, rolls }: SimpleDiceRoll): string {
  return simpleRollNotation(notation, rolls, 0).replace(/[+-]\d+$/, "");
}

/** Untrusted notations longer than any real one are never parsed. */
export const MAX_STORED_NOTATION = 200;

const rolledStanding = ({ total, successLevel }: SimpleDiceRoll): RollStanding => ({ total, successLevel });

/** A stored plain roll that is its dice plus a number, and no change of another. */
function isChangeableRoot(root: DiceRoll): root is SimpleDiceRoll {
  return root.type === "simple" && root.adjustment === undefined && !root.pool && !root.successPool
    && root.targetValue === undefined && root.notation.length <= MAX_STORED_NOTATION;
}

/** Whether an adjustment shows the root's own dice to the root's own audience, starting from what the root counts as. */
function continuesRoot(roll: AdjustmentRoll, root: DiceRoll, standing: RollStanding): boolean {
  const { before, treatAs } = roll.adjustment;
  return (
    isChangeableRoot(root) &&
    root.visibility === roll.visibility &&
    root.rolls.length === roll.rolls.length &&
    root.rolls.every((face, index) => face === roll.rolls[index]) &&
    diceOf(root) === diceOf(roll) &&
    sameStanding(before, standing) &&
    // A treated roll keeps its tier until another treatment
    (!before.tierFixed || treatAs !== undefined || roll.successLevel === before.successLevel)
  );
}

/** What the loaded messages say of each other: follow-up → the message it attaches under, and root message → what its roll counts as now. */
function followRolls(messages: readonly ChatMessage[]) {
  // The ids come from the client: only attach under the sender's own roll
  const rollKey = (message: ChatMessage, rollId: string) => JSON.stringify([message.senderId, rollId]);
  const byRoll = new Map<string, ChatMessage>();
  for (const message of messages) {
    if (message.type === "dice_roll" && message.diceRoll) byRoll.set(rollKey(message, message.diceRoll.id), message);
  }
  const targets = new Map<string, ChatMessage>();
  /** Root message id → what its roll counts as after the adjustments attached so far */
  const standings = new Map<string, RollStanding>();
  for (const message of messages) {
    const roll = message.diceRoll;
    if (message.type !== "dice_roll" || !roll) continue;
    if (isAdjustment(roll)) {
      const root = byRoll.get(rollKey(message, roll.adjustment.rollId));
      if (root?.diceRoll?.type !== "simple") continue;
      if (!continuesRoot(roll, root.diceRoll, standings.get(root.id) ?? rolledStanding(root.diceRoll))) continue;
      targets.set(message.id, root);
      standings.set(root.id, standingAfter(roll));
      continue;
    }
    if (!(isFollowUp(roll) || isSuccessPoolPush(roll)) || !roll.followsRollId) continue;
    const original = byRoll.get(rollKey(message, roll.followsRollId));
    if (original && original.id !== message.id) targets.set(message.id, original);
  }
  return { targets, standings };
}

/**
 * Follow-up message id → the message holding the roll it follows; only for originals that are
 * loaded. A roll's adjustments attach in order, each starting from where the one before it left
 * the roll: a row that does not (forged, or the same change twice) stays a roll of its own.
 */
export function rollFollowTargets(messages: readonly ChatMessage[]): Map<string, ChatMessage> {
  return followRolls(messages).targets;
}

/** A roll in the table's chat that its roller may still change (`announceAdjustment`), as everyone sees it. */
export interface TableRoll {
  readonly id: string;
  readonly senderId: string;
  readonly characterId?: string;
  /** What was rolled, in the roller's words. */
  readonly label: string;
  readonly standing: RollStanding;
  /** The GM rolled it for the character, so the GM is who can change it. */
  readonly onBehalf?: true;
  /** The changes attached to it that someone else gave, in order; absent without one. */
  readonly changes?: readonly GivenChange[];
}

/** A change of a roll in the chat that someone gave its roller. */
export interface GivenChange {
  /** `DiceRoll.id` of the change's own message. */
  readonly id: string;
  /** 「送上禮物 +2」 */
  readonly label: string;
  readonly giver: RollChangeGiver;
}

/**
 * The loaded rolls everyone sees whose total is graded (`2d6+1`, 7–9), newest first. A hidden roll is
 * never listed, nor are dice typed into the chat: they have no label, and no sheet that could change them.
 */
export function changeableTableRolls(messages: readonly ChatMessage[]): TableRoll[] {
  const { standings, targets } = followRolls(messages);
  const given = new Map<string, GivenChange[]>();
  for (const { id, diceRoll } of messages) {
    const root = targets.get(id);
    if (!root || diceRoll?.type !== "simple" || !diceRoll.adjustment?.giver) continue;
    given.set(root.id, [...(given.get(root.id) ?? []), { id: diceRoll.id, label: diceRoll.label ?? "", giver: diceRoll.adjustment.giver }]);
  }
  return messages.flatMap((message): TableRoll[] => {
    const roll = message.diceRoll;
    if (message.type !== "dice_roll" || roll?.type !== "simple" || !message.senderId) return [];
    if (roll.visibility !== "all" || roll.successLevel === undefined || !isChangeableRoot(roll) || roll.labelIsResult || roll.pushed || roll.tableDraw) return [];
    if (!roll.label) return [];
    const changes = given.get(message.id);
    const characterId = message.characterId ?? roll.characterId;
    return [{
      id: roll.id, senderId: message.senderId, ...(characterId && { characterId }), label: roll.label,
      standing: standings.get(message.id) ?? rolledStanding(roll), ...(roll.onBehalf === true && { onBehalf: true }), ...(changes && { changes }),
    }];
  }).reverse();
}
