import type { ComponentType } from "react";
import { defineHostPort } from "./host-ports";

export interface TableCreaturePreviewProps {
  readonly systemSlug: string;
  readonly catalogId: string;
  readonly entryId: string;
}

/**
 * A catalog creature as the bestiary previews it before the GM puts it on the table: the System's
 * read-only card or stat block. Lent by the play route's composition, which loads each System's
 * preview on first use; without it the bestiary shows the entry's summary only.
 */
export const tableCreaturePreview = defineHostPort<ComponentType<TableCreaturePreviewProps>>("tableCreaturePreview");
