import type { MapSourceRef } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import type { TableMapEntry } from "./map-list";
import type { MapFrameRect } from "./map-frame";
import { mapSourceKey } from "./source-ref";

export interface FrameFocus { kind: "frame"; entryKey: string; rect: MapFrameRect }

/** Match only entries the map tab can actually open for this viewer. A row id never falls back to a source. */
export function snapshotFocus(entries: readonly TableMapEntry[], id: string, source?: MapSourceRef): FrameFocus | null {
  const parts = /^skald-map:([^:]+):([\d.,]+)(?::[^:]+)?$/.exec(id);
  if (!parts) return null;
  const coords = parts[2].split(",");
  if (coords.length !== 4 || coords.some((n) => !n || !Number.isFinite(+n) || +n < 0 || +n > 1)) return null;
  const [u0,v0,u1,v1] = coords.map(Number);
  if (u0 >= u1 || v0 >= v1) return null;
  const entry = entries.find((e) => parts[1] === "source" ? source && (e.kind === "table" || e.kind === "source") && mapSourceKey(e.ref) === mapSourceKey(source)
    : (e.kind === "table" || e.kind === "custom") && e.map.id === parts[1]);
  return entry ? { kind: "frame", entryKey: entry.key, rect: { u0, v0, u1, v1 } } : null;
}
