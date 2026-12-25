/**
 * The commands `table_maps_execute` runs as one zod schema: the single
 * source of their shape. `commands.ts` infers the command types from it, and a caller that takes
 * a command from outside (an agent) parses it here before sending. Each command has exactly the
 * keys the server requires; the server still checks and reauthorizes every call.
 */
import { z } from "zod";
import { CUSTOM_MAP_LIMITS, CUSTOM_PLACE_KINDS } from "./custom-map";
import { isPlaceId } from "./places";
import { SHARED_MAP_OWNER } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import { isMapSourceId } from "./source-ref";
import { CLAIM_ROLES, isHolderSlug, MAP_LIMITS, MAP_VISIBILITIES, MARKER_ICONS, MARKER_REF_KINDS, textLength } from "./view";

/** A type with every property, array and tuple readonly, all the way down. */
export type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

const uuid = z.uuid();
/** Text of 1..max characters as Postgres counts them (code points). */
const text = (max: number) => z.string().refine((value) => textLength(value) >= 1 && textLength(value) <= max, `1 to ${max} characters`);
/** A body kept as written: not blank, at most `max` characters. */
const body = (max: number) => z.string().refine((value) => value.trim() !== "" && textLength(value) <= max, `Not blank, at most ${max} characters`);
const slug = z.string().refine(isHolderSlug, "A slug: lower-case words joined by hyphens, at most 60 characters");
const revision = z.int().min(1);

export const mapVisibilitySchema = z.enum(MAP_VISIBILITIES)
  .describe("public: every member sees it; gm: only the GM and GM assistants.");
export const placeIdSchema = z.string().refine(isPlaceId, "A place id `<namespace>.<kind>.<slug>` of at most 80 characters");
export const colourSchema = z.string().regex(/^#[0-9a-f]{6}$/, "A lower-case hex colour such as #c0392b");
/** A coordinate in the map's unit frame: 0..1 from the image's top left, u across and v down. */
export const unitCoordinateSchema = z.number().min(0).max(1);
const unitPoint = z.tuple([unitCoordinateSchema, unitCoordinateSchema]);

export const markerRefSchema = z.strictObject({ kind: z.enum(MARKER_REF_KINDS), id: z.string() }).refine(
  (ref) => ref.kind === "faction" ? isHolderSlug(ref.id) : uuid.safeParse(ref.id).success,
  "A faction's slug, or an organization's UUID",
);

export const holderSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("organization"), organizationId: uuid }),
  z.strictObject({ kind: z.literal("faction"), factionId: slug }),
  z.strictObject({ kind: z.literal("text"), text: text(MAP_LIMITS.holderText) }),
]);

export const markerFieldsSchema = z.strictObject({
  label: text(MAP_LIMITS.label),
  icon: z.enum(MARKER_ICONS),
  colour: colourSchema.nullable(),
  note: body(MAP_LIMITS.markerNote).nullable(),
  u: unitCoordinateSchema,
  v: unitCoordinateSchema,
  placeId: placeIdSchema.nullable(),
  ref: markerRefSchema.nullable(),
  visibility: mapVisibilitySchema,
});

export const customGeometrySchema = z.union([
  z.strictObject({ polygon: z.array(unitPoint).min(3).max(CUSTOM_MAP_LIMITS.polygonPoints) }),
  z.strictObject({ circle: z.strictObject({ centre: unitPoint, radius: z.number().gt(0).max(CUSTOM_MAP_LIMITS.maxRadius) }) }),
]);

/** Each command by kind; `tableMapCommandSchema` is their union. */
export const MAP_COMMAND_VARIANTS = {
  ensure: z.strictObject({
    kind: z.literal("map.ensure"), origin: z.enum(["system", "extension", "shared"]),
    owner: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/), map: z.string().refine(isMapSourceId, "A source id `<namespace>.<slug>`"),
  }).refine((command) => command.origin !== "shared" || command.owner === SHARED_MAP_OWNER, { message: "A shared source is owned by `skald`", path: ["owner"] }),
  update: z.strictObject({
    kind: z.literal("map.update"), mapId: uuid, title: text(MAP_LIMITS.title).nullable(), visibility: mapVisibilitySchema,
    sortOrder: z.int().min(0).max(10_000), expectedRevision: revision,
  }),
  markerPlace: markerFieldsSchema.extend({ kind: z.literal("marker.place"), mapId: uuid }),
  markerUpdate: markerFieldsSchema.extend({ kind: z.literal("marker.update"), markerId: uuid, expectedRevision: revision }),
  markerRemove: z.strictObject({ kind: z.literal("marker.remove"), markerId: uuid }),
  claimSet: z.strictObject({
    kind: z.literal("claim.set"), mapId: uuid, placeId: placeIdSchema, holder: holderSchema, visibility: mapVisibilitySchema,
    role: z.enum(CLAIM_ROLES), colour: colourSchema.nullable(), crewCells: z.array(slug).max(64), expectedRevision: revision.nullable(),
  }),
  claimClear: z.strictObject({ kind: z.literal("claim.clear"), claimId: uuid }),
  /** An organization sheet's editor (or the GM) places one of its claim cells at a public place. */
  locateCell: z.strictObject({ kind: z.literal("claim.locate_cell"), mapId: uuid, placeId: placeIdSchema, organizationId: uuid, cellId: slug }),
  unlocateCell: z.strictObject({ kind: z.literal("claim.unlocate_cell"), organizationId: uuid, cellId: slug }),
  noteSave: z.strictObject({
    kind: z.literal("note.save"), mapId: uuid, placeId: placeIdSchema, visibility: mapVisibilitySchema,
    body: body(MAP_LIMITS.placeNote), expectedRevision: revision.nullable(),
  }),
  noteClear: z.strictObject({ kind: z.literal("note.clear"), mapId: uuid, placeId: placeIdSchema, visibility: mapVisibilitySchema }),
  // Custom maps: the upload route sends map.create_custom; a GM draws places.
  createCustom: z.strictObject({
    kind: z.literal("map.create_custom"), assetId: uuid, title: text(MAP_LIMITS.title), visibility: mapVisibilitySchema,
    width: z.int().min(1).max(CUSTOM_MAP_LIMITS.side), height: z.int().min(1).max(CUSTOM_MAP_LIMITS.side),
    rightsVersion: z.string(), rightsLocale: z.enum(["zh-TW", "en"]),
  }),
  placeSet: z.strictObject({
    kind: z.literal("place.set"), mapId: uuid, placeId: placeIdSchema.nullable(), placeKind: z.enum(CUSTOM_PLACE_KINDS),
    name: text(CUSTOM_MAP_LIMITS.placeName), geometry: customGeometrySchema, expectedRevision: revision.nullable(),
  }),
  placeRemove: z.strictObject({ kind: z.literal("place.remove"), mapId: uuid, placeId: placeIdSchema }),
} as const;

const V = MAP_COMMAND_VARIANTS;
export const tableMapCommandSchema = z.discriminatedUnion("kind", [
  V.ensure, V.update, V.markerPlace, V.markerUpdate, V.markerRemove, V.claimSet, V.claimClear, V.locateCell, V.unlocateCell,
  V.noteSave, V.noteClear, V.createCustom, V.placeSet, V.placeRemove,
]);
