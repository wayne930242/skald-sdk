/**
 * The commands `table_maps_execute` runs, typed from their schema
 * (`command-schema.ts`), and its refusals. Every command but `claim.locate_cell` and
 * `claim.unlocate_cell` is the GM runners'; the server reauthorizes every call and every replay.
 */
import type { z } from "zod";
import type { MapSourceRef } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import type { ViewFrame } from "./map-view";
import type { StreetStyle } from "./vector-layers";
import type { NamedPlayArea } from "./play-area";
import type { ScaleSetting } from "./scale";
import type { SourceMetric } from "./source-model";
import type { CustomGeometry, CUSTOM_MAP_RIGHTS_VERSION } from "./custom-map";
import type { GenerationRecipe } from "./generation-recipe";
import type { MapVisibility } from "./view";
import type { DeepReadonly, holderSchema, MAP_COMMAND_VARIANTS, markerFieldsSchema, tableMapCommandSchema } from "./command-schema";
import { roundCoordinate } from "./coordinates";
import { MAP_LIMITS, textLength } from "./view";

export type TableMapHolderInput = DeepReadonly<z.output<typeof holderSchema>>;

export type MarkerFields = DeepReadonly<z.output<typeof markerFieldsSchema>>;

/** A domain refusal, not a new database/RPC error. Applies to both setting and clearing. */
export const SCALE_LOCKED = "scale_locked";
export interface ScaleLocked { readonly ok: false; readonly code: typeof SCALE_LOCKED }
export function scaleCommandRefusal(source: SourceMetric | null): ScaleLocked | null {
  return source?.projection ? { ok: false, code: SCALE_LOCKED } : null;
}

export type SetScaleCommand = { readonly kind: 'map.set_scale'; readonly mapId: string; readonly expectedRevision: number } & ScaleSetting;

/**
 * Where a new map goes in the table's tree (ADR 0029): under `parentMapId`, on its landmark
 * `parentPlaceId` or one of the table's markers `parentMarkerId` there (never both). Left out,
 * the map is made at the top level. A command without a marker leaves `parentMarkerId` out.
 */
export interface NewMapParent {
  readonly parentMapId?: string | null;
  readonly parentPlaceId?: string | null;
  readonly parentMarkerId?: string | null;
}

export interface SetViewCommand {
  readonly kind: "map.set_view";
  readonly mapId: string;
  readonly view: ViewFrame | null;
}

/** The play areas of a map (ADR 0034 §遊戲範圍), the whole ordered list; empty for the whole map. GM runners only. */
export interface SetAreasCommand {
  readonly kind: "map.set_areas";
  readonly mapId: string;
  readonly areas: readonly NamedPlayArea[];
  readonly streetStyle?: StreetStyle;
}

export type TableMapCommand = DeepReadonly<z.output<typeof tableMapCommandSchema>>
  | SetScaleCommand
  | SetViewCommand
  | SetAreasCommand
  | { readonly kind: "map.remove"; readonly mapId: string }
  | { readonly kind: "map.archive" | "map.restore"; readonly mapId: string; readonly expectedRevision: number }
  /**
   * Moves a map under another (or to the top level), on one of its landmarks, one of the table's
   * markers there, or neither (ADR 0029). `parentMarkerId` left out reads as null.
   */
  | {
    readonly kind: "map.set_parent"; readonly mapId: string; readonly parentMapId: string | null;
    readonly parentPlaceId: string | null; readonly parentMarkerId?: string | null; readonly expectedRevision: number;
  }
  /** The upload route's map.create_custom may name a parent; the agent-facing schema does not. */
  | (DeepReadonly<z.output<typeof MAP_COMMAND_VARIANTS.createCustom>> & NewMapParent)
  | CreateGeneratedMapCommand
  | LocationCommand
  | OwnMarkerCommand;

/**
 * Moves a character (ADR 0029 §角色所在地): a GM runner any of the table's, an approved player only
 * their own, onto a map they see; `expectedRevision` is the location's, null when it has none.
 */
export type LocationCommand =
  | {
    readonly kind: "location.set"; readonly characterId: string; readonly mapId: string; readonly placeId: string | null;
    readonly u: number | null; readonly v: number | null; readonly expectedRevision: number | null;
  }
  | { readonly kind: "location.clear"; readonly characterId: string };

/** What a player writes of their own marker: always public, pointing at nothing, on no place. */
export interface OwnMarkerFields {
  readonly label: string;
  readonly icon: MarkerFields["icon"];
  readonly note: string | null;
  readonly u: number;
  readonly v: number;
}

/** A player's own markers (ADR 0029 §玩家標記); a GM runner edits them with marker.update/remove. */
export type OwnMarkerCommand =
  | ({ readonly kind: "marker.place_own"; readonly mapId: string } & OwnMarkerFields)
  | ({ readonly kind: "marker.update_own"; readonly markerId: string; readonly expectedRevision: number } & OwnMarkerFields)
  | { readonly kind: "marker.remove_own"; readonly markerId: string };

/** Initial rows have no database IDs or revisions. The transaction allocates those. */
export type GeneratedPlaceInput = { readonly name: string } & (
  | { readonly kind: "region"; readonly geometry: Extract<CustomGeometry, { readonly polygon: unknown }> }
  | { readonly kind: "landmark"; readonly geometry: Extract<CustomGeometry, { readonly circle: unknown }> }
);

/** The `generation` multipart JSON field; order is part of the replayed command. */
export interface GeneratedMapManifest {
  readonly recipe: GenerationRecipe;
  readonly places: readonly GeneratedPlaceInput[];
}

/** Dispatchable RPC payload; the upload route builds it from a generated upload. */
export interface CreateGeneratedMapCommand extends NewMapParent {
  readonly kind: "map.create_generated";
  readonly assetId: string; // Must equal the outer operationId.
  readonly title: string;
  readonly visibility: MapVisibility;
  readonly width: number;
  readonly height: number;
  readonly rightsVersion: typeof CUSTOM_MAP_RIGHTS_VERSION;
  readonly rightsLocale: "zh-TW" | "en";
  readonly byteHash: string; // Lowercase SHA-256 of the PNG, computed on the server.
  readonly generation: GeneratedMapManifest;
}

export interface CreateGeneratedMapReceipt {
  readonly kind: "map.create_generated";
  readonly mapId: string;
  readonly assetId: string;
  readonly revision: number;
}
export const TABLE_MAPS_ERROR_CODES = ["forbidden", "not_found", "conflict", "invalid", "unavailable"] as const;
export type TableMapsErrorCode = (typeof TABLE_MAPS_ERROR_CODES)[number];

export type TableMapsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: TableMapsErrorCode; readonly detail?: string };

/** The `map.ensure` of a source. */
export function ensureCommand(ref: MapSourceRef): TableMapCommand | null {
  if (ref.origin === "custom") return null;
  return { kind: "map.ensure", origin: ref.origin, owner: ref.owner, map: ref.map };
}

/** A point as the database stores it, kept inside the unit frame. */
export function unitPoint(u: number, v: number): { u: number; v: number } {
  const clamp = (value: number) => Math.min(1, Math.max(0, roundCoordinate(value)));
  return { u: clamp(u), v: clamp(v) };
}

/** A trimmed text within the server's limit, or null. */
export function cleanText(value: string, max: number): string | null {
  const trimmed = value.trim();
  return textLength(trimmed) >= 1 && textLength(trimmed) <= max ? trimmed : null;
}

/** A note body: kept as written, refused when blank or too long. */
export function cleanBody(value: string, max: number): string | null {
  return value.trim() !== "" && textLength(value) <= max ? value : null;
}

export const NOTE_MAX = MAP_LIMITS.placeNote;
