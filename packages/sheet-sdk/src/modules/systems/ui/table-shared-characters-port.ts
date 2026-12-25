import type { TableSharedCharacters } from "../domain/table-shared-characters";
import { defineHostPort } from "./host-ports";

/** The table's shared player characters for sheet code (ADR 0024 §關係圖); a table session lends it. */
export const tableSharedCharactersPort = defineHostPort<TableSharedCharacters>("tableSharedCharacters");
