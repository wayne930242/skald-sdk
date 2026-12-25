import type { AppKept } from "@skald/sheet-sdk/modules/systems";
import { fateRecord } from "../domain/normalize";

/**
 * What a ledger entry moved the fate points by. A balance carried out of a table brings them to an amount
 * whatever they were, so it says nothing about points spent elsewhere. Entries never change or go.
 */
function fatePointChange(before: unknown, after: unknown): number | undefined {
  const { delta, tableCarryOut } = fateRecord(after);
  if (before !== undefined || tableCarryOut !== undefined) return undefined;
  return Number.isSafeInteger(delta) ? (delta as number) : undefined;
}

/**
 * What a Fate card records for itself. An injury's record counts only while it names the text on the
 * card (`readFateInjury`), and a stunt is used up only in the session it names (`fateStuntAvailable`).
 */
export const FATE_APP_KEPT: readonly AppKept[] = [
  { at: "fateV2>ledger", keep: "joined", id: "operationId" },
  {
    at: "fatePoints", keep: "counted", log: "fateV2>ledger", id: "operationId", change: fatePointChange, within: (points) => Math.max(0, points),
    // A new session tops the points up to the refresh: what was spent before it no longer counts, and it may leave no entry.
    during: "fateV2>session>id",
  },
  { at: "fateV2>receipts>*", keep: "cloud" },
  { at: "fateV2>scene", keep: "furthest", by: "sequence" },
  { at: "fateV2>session", keep: "furthest", by: "sequence" },
  { at: "fateV2>majorMilestoneSequence", keep: "furthest" },
  { at: "fateV2>preset>version", keep: "cloud" },
  { at: "fateV2>harm>consequences>mild", keep: "named", by: "injuryText", of: "mildConsequence" },
  { at: "fateV2>harm>consequences>moderate", keep: "named", by: "injuryText", of: "moderateConsequence" },
  { at: "fateV2>harm>consequences>severe", keep: "named", by: "injuryText", of: "severeConsequence" },
  { at: "fateV2>harm>extraMild>*>metadata", keep: "named", by: "injuryText", of: "fateV2>harm>extraMild>*>text" },
  { at: "fateV2>harm>conditions>*>metadata", keep: "named", by: "injuryText", of: "fateV2>harm>conditions>*>text" },
  { at: "fateV2>harm>extreme>operationId", keep: "cloud" },
  { at: "fateV2>harm>extreme>majorMilestoneSequence", keep: "furthest" },
  { at: "stunts>stunts>#>usedSessionId", keep: "named", of: "fateV2>session>id" },
];

/** On the built-in sheet the heading is also the app's: a copy for older sheets, in the language of who edited last. */
export const FATE_BUILTIN_APP_KEPT: readonly AppKept[] = [{ at: "aspects>aspects>#>label", keep: "cloud" }, ...FATE_APP_KEPT];
