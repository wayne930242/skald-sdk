import type { Schema } from "@skald/types/schema";

/**
 * A plugin may resolve the resource fields whose sheet uses its own rules rather than the generic runtime.
 * `rank` (0 first) says which matter most where a row has no room for all: a published schema cannot,
 * as the database stores its fields in key order.
 */
export type PartyResourceReader = (
  schema: Schema,
  sheet: { data: Record<string, unknown>; derivedOverrides: Readonly<Record<string, unknown>> },
) => Readonly<Record<string, { current?: number; max?: number; rank?: number }>>;
