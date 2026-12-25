/**
 * The layer groups of a vector street map (ADR 0038): what a viewer may switch on and off in the
 * layer menu. A vector source declares them as its `layers` (ids from `VECTOR_LAYER_GROUPS`); each
 * group is a set of Protomaps Basemap v4 style layers, shown or hidden by style alone — the tiles
 * stay the same. Land, the background and anything this list does not know are always drawn.
 */
export const VECTOR_LAYER_GROUPS = ["streets", "buildings", "water", "pois", "places", "terrain"] as const;
export const STREET_STYLES = ["light", "parchment", "noir", "neon"] as const;
export type StreetStyle = (typeof STREET_STYLES)[number];
export const isStreetStyle = (value: unknown): value is StreetStyle =>
  (STREET_STYLES as readonly unknown[]).includes(value);
export type VectorLayerGroup = (typeof VECTOR_LAYER_GROUPS)[number];

export const isVectorLayerGroup = (value: unknown): value is VectorLayerGroup =>
  (VECTOR_LAYER_GROUPS as readonly unknown[]).includes(value);

/** The group a Protomaps v4 style layer belongs to; null for one that is always drawn (background, earth). */
export function vectorLayerGroup(styleLayerId: string): VectorLayerGroup | null {
  if (styleLayerId === "terrain") return "terrain";
  if (styleLayerId === "pois") return "pois";
  if (styleLayerId === "buildings" || styleLayerId === "address_label") return "buildings";
  if (styleLayerId.startsWith("roads_")) return "streets";
  if (styleLayerId === "water" || styleLayerId.startsWith("water_") || styleLayerId === "landcover" || styleLayerId.startsWith("landuse_")) return "water";
  if (styleLayerId.startsWith("places_") || styleLayerId.startsWith("boundaries") || styleLayerId === "earth_label_islands") return "places";
  return null;
}

/** Whether a style layer is drawn when the viewer shows `shown` groups. */
export function styleLayerVisible(styleLayerId: string, shown: ReadonlySet<string>): boolean {
  const group = vectorLayerGroup(styleLayerId);
  return group === null || shown.has(group);
}
