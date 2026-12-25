import { scaleCommandRefusal, type ScaleLocked, type SetScaleCommand, type TableMapsResult } from './commands';
import type { SourceMetric } from './source-model';
import { isMapScale } from './scale';
import type { OpenTableMap } from './view';

/** SDK map command reducer, after the transport resolves an open map for the GM runner. */
export function applyMemoryScale(map: OpenTableMap, command: SetScaleCommand, source: SourceMetric | null = null):
  TableMapsResult<OpenTableMap> | ScaleLocked {
  if (command.mapId !== map.id) return { ok: false, code: 'not_found' };
  if (command.expectedRevision !== map.revision) return { ok: false, code: 'conflict', detail: 'revision' };
  const locked = scaleCommandRefusal(source);
  if (locked) return locked;
  const { scale: _previous, ...rest } = map;
  const updated = { ...rest, revision: map.revision + 1 };
  if (command.unit === null) return command.label === null && command.perWidth === null && command.ref === null
    ? { ok: true, value: updated } : { ok: false, code: 'invalid', detail: 'scale' };
  if (!isMapScale(command)) return { ok: false, code: 'invalid', detail: 'scale' };
  const { kind: _kind, mapId: _mapId, expectedRevision: _revision, ...scale } = command;
  return { ok: true, value: { ...updated, scale: structuredClone(scale) } };
}
