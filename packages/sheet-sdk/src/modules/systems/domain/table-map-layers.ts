/**
 * Map layers (ADR 0023 §補記：圖層): what another context draws over a table map, as data only.
 *
 * A provider (Table Relations, or a later one) turns the caller's own projection into nodes, lines
 * and areas; the map engine (Table Maps) decides which to show and draws them. Neither side imports
 * the other: both depend on this contract. `gmOnly` is a display flag computed from the GM's own
 * projection, so turning the GM's marks off filters the GM's screen and changes no data.
 */
import type { TableMapClaimRef } from "./table-maps-port";

export type MapLayerOrigin = "art" | "core" | "provider";

/** A legend row: the symbol a layer draws, with its meaning. */
export type MapLegendItem =
  | { readonly kind: "node"; readonly label: string; readonly style: MapNodeStyle }
  | { readonly kind: "stroke"; readonly label: string; readonly style: MapStrokeStyle }
  | { readonly kind: "area"; readonly label: string };

export interface MapLayerSpec {
  /** "art:<source layer id>" | "turf" | "markers" | a provider's own id, such as "relations.entities". */
  readonly id: string;
  readonly origin: MapLayerOrigin;
  /** Localized by whoever declares the layer. */
  readonly label: string;
  /** The heading the layer menu groups a provider's layers under, localized; core layers have their own. */
  readonly group?: string;
  /** Shown before the caller chose: on the 地圖 tab, and on a map embedded in another tab. */
  readonly defaultOn: { readonly tab: boolean; readonly embed: boolean };
  readonly legend?: readonly MapLegendItem[];
}

/** On a place of the map (its anchor), or at a point in unit coordinates of the frame. */
export type MapFeatureAt = { readonly placeId: string } | { readonly u: number; readonly v: number };

/** The vocabulary `components/diagram` draws. */
export interface MapNodeStyle {
  readonly shape: "circle" | "diamond";
  /** 0..1: the node's size between the smallest and the largest the engine draws. */
  readonly size: number;
  readonly filled: boolean;
  readonly tone: "ink" | "hidden";
  /** Short text inside the node, such as a tier. */
  readonly badge?: string;
}

export interface MapStrokeStyle {
  readonly line: "solid" | "dashed" | "double";
  readonly colour: string;
  readonly arrow: boolean;
  /** Short text at the line's middle. */
  readonly value?: string;
}

/** What a node stands for: an entity kind (faction, organization, npc …) and its id. */
export interface MapFeatureRef {
  readonly kind: string;
  readonly id: string;
}

/** One line of a node's card: another entity and the tie with it, in the provider's words. */
export interface MapCardTie {
  readonly id: string;
  readonly name: string;
  /** The tie in words, such as 「+2 友好」. */
  readonly value: string;
  readonly colour: string;
  /** A GM-only tie, or one with a hidden end: the GM marks switch hides it. */
  readonly gmOnly: boolean;
}

/** A button of a node's card; the provider's `act` runs it. */
export interface MapCardAction {
  readonly id: string;
  readonly label: string;
}

/**
 * What a selected node's anchored card says (ADR 0023 §補記：圖層: the provider gives the content, the
 * engine draws it): its name, a few facts (such as tier and hold), its ties, and its buttons.
 */
export interface MapFeatureCard {
  /** A short word above the name, such as the entity's kind. */
  readonly kicker: string;
  readonly title: string;
  /** The title's face: display (the default) for a name, text for words such as 「這一點（42, 61）」. */
  readonly titleFont?: "display" | "text";
  /** A mark beside the name, such as 「僅 GM」 on a hidden entity; null for none. */
  readonly badge: string | null;
  readonly facts: readonly { readonly label: string; readonly value: string }[];
  /** The ties section's heading; empty leaves the section out (a card that names no ties). */
  readonly tiesLabel: string;
  readonly ties: readonly MapCardTie[];
  /** Said when no tie is shown. */
  readonly noTies: string;
  readonly actions: readonly MapCardAction[];
}

export interface MapNodeFeature {
  readonly kind: "node";
  readonly id: string;
  readonly layer: string;
  readonly at: MapFeatureAt;
  readonly style: MapNodeStyle;
  readonly label: string;
  /** The node's accessible name. */
  readonly aria: string;
  readonly gmOnly: boolean;
  readonly ref: MapFeatureRef | null;
  /** The card a selected node opens over the map; without one the board handles the selection itself. */
  readonly card?: MapFeatureCard;
}

export interface MapEdgeFeature {
  readonly kind: "edge";
  readonly id: string;
  readonly layer: string;
  /** Node feature ids. */
  readonly from: string;
  readonly to: string;
  readonly style: MapStrokeStyle;
  readonly gmOnly: boolean;
}

export interface MapAreaFeature {
  readonly kind: "area";
  readonly id: string;
  readonly layer: string;
  readonly placeId: string;
  readonly fill: "hatch";
  readonly gmOnly: boolean;
  /** Shown only while this ref is selected; always shown when null. */
  readonly whenSelected: MapFeatureRef | null;
}

export type MapFeature = MapNodeFeature | MapEdgeFeature | MapAreaFeature;

export interface MapLayerContribution {
  readonly layers: readonly MapLayerSpec[];
  readonly features: readonly MapFeature[];
}

/** A claim of this map as the caller's `table_maps_view` shows it, with the holder it names. */
export interface MapLayerClaim extends TableMapClaimRef {
  /** The faction or organization holding the place; null for a free-text holder or a sheet the caller does not read. */
  readonly holder: MapFeatureRef | null;
  /** The holder's name as this map's projection gives it (an organization sheet's name); null when it gives none. */
  readonly holderName?: string | null;
}

/** What the engine tells a provider about the map it draws on (the caller's projection of this map). */
export interface MapLayerContext {
  readonly isGm: boolean;
  /** The table map's id; null before its first write. */
  readonly mapId: string | null;
  readonly locale: string;
  readonly places: ReadonlyMap<string, {
    readonly id: string;
    readonly parent: string | null;
    readonly shape: "region" | "point" | "route";
  }>;
  /** The source's links, such as `faction:<id>` with role `hq` or `turf`. */
  readonly links: readonly { readonly subject: string; readonly places: readonly string[]; readonly role?: string }[];
  /** This map's claims from the same `table_maps_view` the engine shows. */
  readonly claims: readonly MapLayerClaim[];
}

export interface MapLayerProvider<S = unknown> {
  readonly id: string;
  /** The caller's own projection; null when the System has none or the read failed. */
  load(tableId: string, locale: string): Promise<S | null>;
  subscribe(tableId: string, listener: () => void): () => void;
  /** Pure: the same snapshot and context give the same contribution. */
  features(snapshot: S, context: MapLayerContext): MapLayerContribution;
  /** Runs a button of a node's card (`MapCardAction.id`), such as opening another tab on it. */
  act?(tableId: string, ref: MapFeatureRef, action: string): void;
}

/** A provider with a fixed snapshot, for tests and the previewer. */
export function memoryMapLayerProvider<S>(
  id: string, snapshot: S | null, features: (snapshot: S, context: MapLayerContext) => MapLayerContribution,
): MapLayerProvider<S> & { changed(next: S | null): void } {
  let current = snapshot;
  const listeners = new Set<() => void>();
  return {
    id,
    load: async () => current,
    subscribe: (_tableId, listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    features,
    changed(next) { current = next; for (const listener of listeners) listener(); },
  };
}
