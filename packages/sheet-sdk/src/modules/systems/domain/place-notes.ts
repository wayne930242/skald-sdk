import type { MapSourceRef } from "./table-map-sources";

interface DeviceNoteText {
  readonly title: string;
  readonly body: string;
  /** Localized heading; ungrouped sections are the place entry itself. */
  readonly group?: string;
}

export interface DevicePlaceSection extends DeviceNoteText {
  /** A place without its own pin, read inside this panel; kind and lore are localized. */
  readonly relatedPlace?: { readonly kind: string; readonly lore: readonly DeviceNoteText[] };
  readonly inherited?: true;
  /** A linked reference article, opened locally without navigation. */
  readonly reference?: string;
  readonly source?: string;
}
/** Local reading only. Never include the result in map commands or shared state. */
export type PlaceNotesPort = (source: MapSourceRef, placeId: string, locale: string, context?: { kind: string; parentId: string | null }) => Promise<readonly DevicePlaceSection[] | null>;
export const NO_PLACE_NOTES: PlaceNotesPort = async () => null;
