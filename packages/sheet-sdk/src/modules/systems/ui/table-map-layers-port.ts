import type { MapLayerProvider } from "../domain/table-map-layers";
import { defineHostPort } from "./host-ports";

/**
 * The layer providers a table map draws (ADR 0023 §補記：圖層). Composition binds them; without a
 * binding (the previewer, a System without a relations profile) the map shows its core layers only.
 */
export const tableMapLayers = defineHostPort<readonly MapLayerProvider[]>("tableMapLayers");
