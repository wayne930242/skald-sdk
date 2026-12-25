export interface PendingMysteryTheory {
  theoryId: string;
  mysteryId: string;
  title: string;
  question: { id: string; title: string } | null;
  clueCount: number;
  complexity: number;
}
export interface MysteryRoll {
  total: number;
  tier: string;
  solved: boolean;
  rollRef: string | null;
}
export interface TableMysteriesPort {
  pendingTheories(tableId: string): readonly PendingMysteryTheory[];
  subscribe(tableId: string, onChange: () => void): () => void;
  recordTheory(
    tableId: string,
    theoryId: string,
    roll: MysteryRoll,
  ): Promise<void>;
  open?(tableId: string, mysteryId: string): void;
  /** A sheet was opened from one of this table's theories: its pending roll comes into view. */
  rollFocusRequested?(tableId: string): boolean;
  /** The sheet brought the roll into view; the request is spent. */
  clearRollFocus?(tableId: string): void;
}
const NO_THEORIES: readonly PendingMysteryTheory[] = [];

export function memoryTableMysteries(
  initial: Readonly<Record<string, readonly PendingMysteryTheory[]>> = {},
) {
  const pending = new Map(Object.entries(initial));
  const listeners = new Map<string, Set<() => void>>();
  const recorded: { tableId: string; theoryId: string; roll: MysteryRoll }[] =
    [];
  const focus = new Set<string>();
  const notify = (tableId: string) =>
    listeners.get(tableId)?.forEach((fn) => fn());
  const port: TableMysteriesPort = {
    pendingTheories: (t) => pending.get(t) ?? NO_THEORIES,
    subscribe(t, fn) {
      const set = listeners.get(t) ?? new Set();
      listeners.set(t, set);
      set.add(fn);
      return () => {
        set.delete(fn);
      };
    },
    async recordTheory(tableId, theoryId, roll) {
      const current = pending.get(tableId) ?? [];
      if (!current.some((t) => t.theoryId === theoryId))
        throw new Error("table_mysteries:conflict");
      pending.set(
        tableId,
        current.filter((t) => t.theoryId !== theoryId),
      );
      recorded.push({ tableId, theoryId, roll });
      notify(tableId);
    },
    rollFocusRequested: (t) => focus.has(t),
    clearRollFocus(t) {
      if (focus.delete(t)) notify(t);
    },
  };
  const requestRollFocus = (tableId: string) => {
    focus.add(tableId);
    notify(tableId);
  };
  return { ...port, recorded, requestRollFocus };
}
