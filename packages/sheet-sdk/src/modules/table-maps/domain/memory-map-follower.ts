import type { TableMapsTransport } from "./transport";
import type { OpenTableMap } from "./view";

type MapPort = Pick<TableMapsTransport, "view" | "execute">;
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Overlay the GM's broadcasts on the follower's own projection, never send a GM row to the follower. */
export function memoryFollower(port: MapPort, rowsFor: (tableId: string) => readonly OpenTableMap[]): MapPort {
  return {
    execute: (table, op, command) => command.kind === "map.set_view"
      ? Promise.resolve({ ok: false, code: "forbidden" }) : port.execute(table, op, command),
    async view(tableId) {
      const reply = await port.view(tableId);
      if (!reply.ok) return reply;
      const raw = reply.value;
      if (!record(raw) || !record(raw.viewer) || raw.viewer.isGm !== false || !Array.isArray(raw.maps)) return { ok: false, code: "invalid" };
      const current = new Map(rowsFor(tableId).map((row) => [row.id, row]));
      const maps: Record<string, unknown>[] = [];
      for (const entry of raw.maps as unknown[]) {
        if (!record(entry) || typeof entry.id !== "string") return { ok: false, code: "invalid" };
        const map = current.get(entry.id);
        if (map?.archivedAt || map?.visibility === "gm" || entry.archivedAt || entry.visibility === "gm") continue;
        const { view: _previous, ...row } = entry;
        maps.push(!row.locked && map?.view ? { ...row, view: { ...map.view } } : row);
      }
      return { ok: true, value: { ...raw, maps } };
    },
  };
}
