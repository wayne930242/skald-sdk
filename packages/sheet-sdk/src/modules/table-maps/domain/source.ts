/**
 * The map source contract `skald/map-source/v1` (ADR 0023 §地圖來源契約): the static description of
 * one interactive map, as data. It names its base art, its frame, layers, the kinds of place and
 * the places, the entries per locale, where turf holders come from, and links from outside ids
 * (`faction:<id>`, `npc:<id>`) to places. The JSON Schema is `data/schemas/map-source.schema.json`;
 * this validator is the one the site, the build checks and the SDK's `check` run.
 */
import type { MapFrame } from "./coordinates";
import { homeRect, sourceMetric } from "./source-cartography";
import { isMapSourceId } from "./source-ref";
import { isVectorLayerGroup } from "./vector-layers";
import {
  MAP_ASSET_KINDS,
  MAP_SOURCE_FORMAT,
  MAP_SOURCE_LOCALES,
  type MapAssetKind,
  type MapSource,
  type MapSourceValidation,
} from "./source-model";
import {
  asset, attribution, Collector, entries, holders, isObject, kinds, layers, links, localized, places, TOP_LEVEL,
} from "./source-parts";

export * from "./source-model";
export { checkSvgAsset } from "./svg-asset";

/**
 * Check a map source document. Never throws: every problem is an issue, and the source is
 * returned only when there are none.
 */
export function validateMapSource(raw: unknown): MapSourceValidation {
  const out = new Collector();
  if (!isObject(raw)) {
    out.add("", "invalid_type");
    return { source: null, issues: out.issues };
  }
  for (const key of Object.keys(raw)) if (!TOP_LEVEL.has(key)) out.add(`/${key}`, "unknown_property");
  if (raw.format !== MAP_SOURCE_FORMAT) out.add("/format", "unknown_format");
  if (!isMapSourceId(raw.id)) out.add("/id", "invalid_id");
  if (raw.catalogue !== undefined && raw.catalogue !== "world") out.add("/catalogue", "invalid_type");
  const title = localized(raw.title, "/title", out);
  const credit = attribution(raw.attribution, out);
  const art = asset(raw.asset, out);
  const metric = sourceMetric(raw, art ? sourceFrame({ asset: art }) : null, out);
  // Vector tiles are placed by longitude and latitude: the board needs the projection that ties them.
  if (art?.kind === "vector" && !metric.projection && raw.projection === undefined) out.add("/projection", "required");
  const home = homeRect(raw.home, out);
  const assetKind = isObject(raw.asset) && (MAP_ASSET_KINDS as readonly unknown[]).includes(raw.asset.kind)
    ? raw.asset.kind as MapAssetKind : null;
  const layerList = layers(raw.layers, out);
  // A vector map's layers are its style groups, switched by style alone.
  if (art?.kind === "vector") layerList.forEach((layer, index) => { if (!isVectorLayerGroup(layer.id)) out.add(`/layers/${index}/id`, "invalid"); });
  const kindList = kinds(raw.kinds, out);
  const placeList = places(raw.places, new Set(kindList.map((kind) => kind.id)), assetKind, out);
  const entryFiles = entries(raw.entries, out);
  const holderCatalogue = holders(raw.holders, out);
  const linkList = links(raw.links, new Set(placeList.map((place) => place.id)), out);
  if (out.issues.length > 0 || !title || !credit || !art || entryFiles === null || holderCatalogue === null) {
    return { source: null, issues: out.issues };
  }
  return {
    source: {
      format: MAP_SOURCE_FORMAT,
      ...(raw.catalogue === "world" ? { catalogue: raw.catalogue } : {}),
      id: raw.id as string,
      title,
      attribution: credit,
      asset: art,
      ...metric,
      ...(home ? { home } : {}),
      layers: layerList,
      kinds: kindList,
      places: placeList,
      ...(entryFiles ? { entries: entryFiles } : {}),
      ...(holderCatalogue ? { holders: holderCatalogue } : {}),
      links: linkList,
    },
    issues: [],
  };
}

/** The source's frame: an SVG's viewBox, a raster's or tiled map's pixel size. */
export function sourceFrame(source: Pick<MapSource, "asset">): MapFrame {
  const { asset: art } = source;
  return art.kind === "svg" ? art.frame : [0, 0, art.width, art.height];
}

/** Every asset name the source serves besides itself: its art, raster variants, tile or vector preview and entries files. */
export function sourceAssetNames(source: MapSource): string[] {
  const names = new Set<string>();
  if (source.asset.kind === "tiles" || source.asset.kind === "vector") {
    if (source.asset.preview) names.add(source.asset.preview.name);
  } else names.add(source.asset.name);
  if (source.asset.kind === "raster") for (const variant of source.asset.variants ?? []) names.add(variant.name);
  for (const locale of MAP_SOURCE_LOCALES) if (source.entries) names.add(source.entries[locale]);
  return [...names];
}

/** The entries file for a UI locale: zh-TW reads zh-TW, every other locale English. */
export function entriesAssetFor(source: MapSource, locale: string): string | null {
  if (!source.entries) return null;
  return locale === "zh-TW" ? source.entries["zh-TW"] : source.entries.en;
}
