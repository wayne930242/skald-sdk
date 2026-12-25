/**
 * A stored value that a System's app keeps for itself: receipts, operation ids, counters. Nobody
 * typed it, so nobody can say which of two versions to keep when it changed both on a device that
 * was offline and in the cloud. Its System says how the two become one instead.
 *
 * `at` is where it is: object keys joined with ">", `*` for any key and `#` for a list's item.
 */
export type AppKept = { readonly at: string } & (
  /**
   * A list each side adds to: what either added stays, what either dropped goes. An entry is known by
   * its `id` key, else by what is in it; one that both changed stays as in the cloud. `limit`: only
   * that many are kept, the newest, which are last.
   */
  | { readonly keep: "joined"; readonly id?: string; readonly limit?: number }
  /** A count that only goes up, or an object that holds one under `by`: the one that got furthest, the cloud's when level. */
  | { readonly keep: "furthest"; readonly by?: string }
  /**
   * A record that counts only while it names the value at `of` (under its key `by`, or by itself): the one
   * that names what the card ends up with, the cloud's when both do or neither. A `*` in `of` is the key at
   * the same place in `at`. A player who then chooses their version of that value gets their record with it.
   */
  | { readonly keep: "named"; readonly by?: string; readonly of: string }
  /** The version number of the object it is in: past both, since the object is now neither's. */
  | { readonly keep: "revision" }
  /**
   * A number with a list at `log` of what was spent and gained: both sides' entries count, one that both have
   * only once. That needs each side's number to be exactly what its own entries make of the starting one; a
   * number typed by hand is a field like any other. `change`: what the number moved by when an entry went
   * from `before` to `after` (`undefined` where there is none), and `undefined` when the entry cannot tell.
   * `within`: the number inside the counter's bounds. `during`: the entries say it all only while neither side
   * changed the value there.
   */
  | {
      readonly keep: "counted";
      readonly log: string;
      readonly id: string;
      readonly change: (before: unknown, after: unknown) => number | undefined;
      readonly within: (total: number) => number;
      readonly during?: string;
    }
  /** Anything else: the cloud's. */
  | { readonly keep: "cloud" }
);
