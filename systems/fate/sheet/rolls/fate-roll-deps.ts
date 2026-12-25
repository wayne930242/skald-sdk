import { liveFateSink, type FateSinkReader } from "./roll-delivery";
import { liveWait, type FateTableWait } from "../table/table-rolls";

/** Test seams for the transport and the dice of a reroll; production uses the live ones. */
export interface FateRollDeps {
  sink: FateSinkReader;
  random: () => number;
  /** Table commands: operation IDs (UUIDs, the receipts' key) and the wait between resends. */
  operationId: () => string;
  wait: FateTableWait;
}

const LIVE_DEPS: FateRollDeps = { sink: liveFateSink, random: () => Math.random(), operationId: () => crypto.randomUUID(), wait: liveWait };
let deps: FateRollDeps = LIVE_DEPS;

/** Replace the sink or the dice for a test; call with no argument to restore them. */
export function setFateRollDeps(next?: Partial<FateRollDeps>) {
  deps = next ? { ...LIVE_DEPS, ...next } : LIVE_DEPS;
}

export const fateRollDeps = (): FateRollDeps => deps;
