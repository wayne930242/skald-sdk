/** A host-backed conditional change to this sheet. The decision is replayable on conflict.
 * null refuses the action; an empty or unchanged patch accepts it without a write. */
export type CommitSheetData = (decide: (latest: Record<string, unknown>) => Record<string, unknown> | null) => Promise<boolean>;
