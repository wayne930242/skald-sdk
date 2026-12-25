import type { ComponentType } from "react";
import type { MapFeatureRef } from "../domain/table-map-layers";
import { defineHostPort } from "./host-ports";

/** The base an embedded map opens on: the 簡圖 drawn from the source's atlas, or the source's full art. */
export type TableMapEmbedBase = "atlas" | "full";

export interface TableMapEmbedProps {
  readonly tableId: string;
  readonly systemSlug: string;
  /** The viewer switches between the bases when the source has an atlas. */
  readonly defaultBase: TableMapEmbedBase;
  /** A layer node to select and open the card of, such as the entity a link asked for; a new `seq` asks again. */
  readonly focus?: { readonly ref: MapFeatureRef; readonly seq: number } | null;
  /**
   * Picks a place instead of browsing the map (a crew's lair or hunting grounds): tapping or
   * searching a place of one of `kinds` (the source's place kinds, `district`, `landmark`) hands it
   * to `onPick`, and `selected` shows as chosen. Layer nodes take no taps then, so a tap always
   * reaches the place under it.
   */
  readonly pick?: TableMapPlacePick | null;
}

/** A place the viewer picked on an embedded map, named in the viewer's locale. */
export interface TableMapPickedPlace {
  /** The source's place id (`harbour.district.old-pier`): stable across locales and maps of the source. */
  readonly id: string;
  readonly kind: string;
  readonly name: string;
}

export interface TableMapPlacePick {
  readonly kinds: readonly string[];
  /** The place id shown as chosen, or null. */
  readonly selected: string | null;
  onPick(place: TableMapPickedPlace): void;
}

/**
 * The table map engine embedded in another context (ADR 0023 §補記：圖層): the map with its camera,
 * minimap, layer menu and the layers of `tableMapLayers`, and no editing panel. It fills the box its
 * host gives it. Composition binds it for the signed-in viewer; without it nothing embeds a map.
 */
export interface TableMapEmbed {
  /** Whether the viewer has a map at this table to embed: undefined while that is asked. */
  useAvailable(tableId: string, systemSlug: string): boolean | undefined;
  readonly Map: ComponentType<TableMapEmbedProps>;
}

export const tableMapEmbed = defineHostPort<TableMapEmbed>("tableMapEmbed");
