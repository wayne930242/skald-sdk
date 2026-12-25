/**
 * What the table learns of a secret roll it may not read (`table_messages.announces_roll_id`):
 * that the GM rolled, or which player did. Each reader words it in their language.
 */
export type SecretRollNotice =
  | { readonly roller: "gm" }
  /** The character's name, or the player's when they rolled without one. */
  | { readonly roller: "player"; readonly name: string };

/**
 * The notice a `system` chat row carries in its `dice_data`, or null for any other row. Only the
 * database writes one: members cannot insert a system row with `dice_data`.
 */
export function parseSecretRollNotice(row: { message_type: string; dice_data: unknown }): SecretRollNotice | null {
  const raw = row.dice_data;
  if (row.message_type !== "system" || !raw || typeof raw !== "object") return null;
  const { type, roller, name } = raw as Record<string, unknown>;
  if (type !== "secret_roll") return null;
  if (roller === "gm") return { roller };
  return roller === "player" && typeof name === "string" && name !== "" ? { roller, name } : null;
}
