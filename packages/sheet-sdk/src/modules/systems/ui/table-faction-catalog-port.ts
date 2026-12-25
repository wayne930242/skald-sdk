import type { TableFactionCatalogPort } from "../domain/table-faction-catalog";
import { defineHostPort } from "./host-ports";

/**
 * The table's faction catalogue for the map's holder picker (ADR 0023, ADR 0024). A System with a
 * faction tracker lends it inside a table session (through its table rules sheet ports);
 * without it the map uses its source's own `holders` catalogue.
 */
export const tableFactionCatalogPort = defineHostPort<TableFactionCatalogPort>("tableFactionCatalog");
