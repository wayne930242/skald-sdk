/**
 * Table clocks as sheet code reaches them (plan S5): a System's sheet at a table lists, creates
 * and ticks the table's progress clocks through this port, never through the table clocks module
 * itself. The app backs it with the table clocks (`modules/table-clocks/ui/system-port.ts`);
 * the SDK previewer keeps them in memory. Permissions are the table's: only its GM creates a clock,
 * a player ticks a public clock that allows it, one segment at a time.
 */

/** A progress clock the viewer can see. `value` is null when its progress is hidden from them. */
export interface TableProgressClock {
  readonly id: string;
  readonly name: string;
  readonly segments: number;
  readonly value: number | null;
  readonly canTick: boolean;
}

/** A new progress clock: its name, 2..12 segments, and who sees it (public by default). */
export interface TableClockDraft {
  readonly name: string;
  readonly segments: number;
  readonly visibility?: "public" | "semi_hidden" | "hidden";
}

export type TableClocksPortError = "forbidden" | "not_found" | "conflict" | "invalid" | "unavailable";
export type TableClocksPortResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: TableClocksPortError };

export interface TableClocksPort {
  /** The table's progress clocks the viewer can see, and whether they may create one. */
  list(tableId: string): Promise<TableClocksPortResult<{ readonly clocks: readonly TableProgressClock[]; readonly canCreate: boolean }>>;
  /**
   * Creates a progress clock: by default public and tickable by players (a long-term project);
   * `semi_hidden` shows players its name and size only, `hidden` shows them nothing, and players
   * tick neither (a faction's clock the GM keeps).
   */
  create(tableId: string, clock: TableClockDraft): Promise<TableClocksPortResult<{ readonly clockId: string }>>;
  /** Ticks a clock `ticks` segments forward, one command per segment for a player. */
  tick(tableId: string, clockId: string, ticks: number): Promise<TableClocksPortResult<{ readonly ticked: number }>>;
  /**
   * Opens the table's 時鐘 tab on a clock, where the host shows one (a table session); absent or
   * false elsewhere.
   */
  open?(tableId: string, clockId: string): boolean;
}

/**
 * Table clocks kept in memory, for a host without a backend (the SDK previewer, tests): the viewer
 * is the GM and every clock is theirs.
 */
export function memoryTableClocks(): TableClocksPort {
  const tables = new Map<string, { id: string; name: string; segments: number; value: number }[]>();
  const of = (tableId: string) => {
    let clocks = tables.get(tableId);
    if (!clocks) tables.set(tableId, (clocks = []));
    return clocks;
  };
  let next = 0;
  return {
    async list(tableId) {
      return { ok: true, value: { clocks: of(tableId).map((clock) => ({ ...clock, canTick: true })), canCreate: true } };
    },
    async create(tableId, clock) {
      const name = clock.name.trim();
      if (!name || !Number.isInteger(clock.segments) || clock.segments < 2 || clock.segments > 12) return { ok: false, code: "invalid" };
      next += 1;
      const id = `clock-${next}`;
      of(tableId).push({ id, name, segments: clock.segments, value: 0 });
      return { ok: true, value: { clockId: id } };
    },
    async tick(tableId, clockId, ticks) {
      const clock = of(tableId).find((entry) => entry.id === clockId);
      if (!clock) return { ok: false, code: "not_found" };
      const before = clock.value;
      clock.value = Math.max(0, Math.min(clock.segments, clock.value + Math.trunc(ticks)));
      return { ok: true, value: { ticked: clock.value - before } };
    },
  };
}
