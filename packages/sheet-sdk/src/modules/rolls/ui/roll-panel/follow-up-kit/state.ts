import type { RollFollowUpProps, RollFollowUpState } from "../roll-follow-ups";

/** Where a follow-up keeps its state: the desk's store for this result, not the component. */
export type FollowUpStore = Pick<RollFollowUpProps, "state" | "updateState">;

export function stored<T>(state: RollFollowUpState, key: string, initial: T): T {
  return Object.hasOwn(state, key) ? (state[key] as T) : initial;
}

/**
 * A `useState` kept in the desk's state for this result under `key`, so closing and reopening the
 * card (which remounts the follow-up) shows it as it was. Values are plain data, never functions.
 */
export function useFollowUpState<T>(
  store: FollowUpStore,
  key: string,
  initial: T,
): [T, (next: T | ((previous: T) => T)) => void] {
  const { updateState } = store;
  const set = (next: T | ((previous: T) => T)) =>
    updateState((state) => {
      const previous = stored(state, key, initial);
      const value = typeof next === "function" ? (next as (previous: T) => T)(previous) : next;
      return { ...state, [key]: value };
    });
  return [stored(store.state, key, initial), set];
}

/** Claim a flag in the result's synchronous store. A custom transition returns null to decline. */
export function claim(
  updateState: FollowUpStore["updateState"],
  keyOrTransition: string | ((state: RollFollowUpState) => RollFollowUpState | null),
): boolean {
  let claimed = false;
  updateState((state) => {
    const next = typeof keyOrTransition === "string"
      ? (state[keyOrTransition] === true ? null : { ...state, [keyOrTransition]: true })
      : keyOrTransition(state);
    if (next === null) return state;
    claimed = true;
    return next;
  });
  return claimed;
}
