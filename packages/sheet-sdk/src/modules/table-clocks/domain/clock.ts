/**
 * Table clocks: what a viewer may see of a table's clocks.
 *
 * `detail` is present only when the viewer may see a clock's state: GMs always, others only
 * for a public clock. A semi-hidden clock reaches a player as its name, kind, segment count
 * and labels, with `detail: null`; a hidden one never reaches them at all.
 */
export type ClockKind = "progress" | "countdown" | "tug";
export type ClockVisibility = "public" | "semi_hidden" | "hidden";

export const CLOCK_VISIBILITIES: readonly ClockVisibility[] = ["public", "semi_hidden", "hidden"];

export interface ClockDetail {
  readonly value: number;
  /** A countdown's six notes ("what happens at this point"); null when it has none. */
  readonly segmentNotes: readonly string[] | null;
  readonly playersCanTick: boolean;
  readonly revision: number;
  /** Waits on another clock that has not filled. */
  readonly locked: boolean;
  /** The clock this one waits on, when the viewer can see it. */
  readonly afterClockId: string | null;
  /** GMs only: filling the previous clock flips this one to its visibility. */
  readonly autoReveal?: boolean;
}

export interface TableClock {
  readonly id: string;
  /** The racing group it races in. */
  readonly groupId: string | null;
  readonly kind: ClockKind;
  readonly name: string;
  /** Progress: segment count; countdown: 6; tug-of-war: the half range N (-N..+N). */
  readonly segments: number;
  readonly visibility: ClockVisibility;
  readonly sideA: string | null;
  readonly sideB: string | null;
  readonly pinned: boolean;
  readonly sortOrder: number;
  readonly archived: boolean;
  readonly detail: ClockDetail | null;
}

export interface ClockGroup {
  readonly id: string;
  readonly kind: "racing";
  readonly name: string;
  readonly visibility: ClockVisibility;
  readonly sortOrder: number;
  readonly archived: boolean;
  /** Present when the viewer may see the race's state. */
  readonly detail: { readonly revision: number; readonly winnerIds: readonly string[] } | null;
}

export interface ClockViewer {
  /** The table owner or an approved GM assistant. */
  readonly isGm: boolean;
  /** An approved member who is not a spectator. */
  readonly canTick: boolean;
}

export interface TableClocksView {
  readonly viewer: ClockViewer;
  readonly groups: readonly ClockGroup[];
  readonly clocks: readonly TableClock[];
}

export const EMPTY_VIEW: TableClocksView = {
  viewer: { isGm: false, canTick: false },
  groups: [],
  clocks: [],
};
