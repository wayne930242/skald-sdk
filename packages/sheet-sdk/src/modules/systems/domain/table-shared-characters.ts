/**
 * One player character shared with the whole table, as the viewer reads it: its sheet data as the
 * table lists it (read-only; a sheet that changes shows here after the table rereads).
 */
export interface TableSharedCharacter {
  readonly id: string;
  readonly name: string;
  /** Its player's display name; null when the table does not name them. */
  readonly ownerName: string | null;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * The player characters shared with the whole table (ADR 0024 §關係圖: a crew sheet's relationship
 * board lists the crew members' friends and rivals). Read-only, and only what the viewer already
 * reads at the table: approved players' copies the GM did not hide (`table_visibility` gm_only),
 * never the GM's own sheets. A table session lends it to the sheets it shows; elsewhere (the SDK
 * previewer, a sheet outside a session) it is absent and the layer that needs it says so.
 */
export interface TableSharedCharacters {
  readonly tableId: string;
  readonly characters: readonly TableSharedCharacter[];
}
