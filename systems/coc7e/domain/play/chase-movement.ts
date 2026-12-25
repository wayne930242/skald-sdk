import type { PlayVital } from "./vitals";

export interface ChaseMovement extends PlayVital {
  followsMov: boolean;
}

/** A host may track movement points of its own. This package has none. */
export const readChaseMovement = (_data: Record<string, unknown>, _effectiveMov: unknown): ChaseMovement | undefined => undefined;
