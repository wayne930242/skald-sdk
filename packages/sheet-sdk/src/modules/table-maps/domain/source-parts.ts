/**
 * The validators of each part of a map source (`source.ts` runs them in order). Each reports its
 * problems to the collector and returns what it could read, or null.
 */
import { isMapFrame, isUnitCoordinate, type MapFrame } from "./coordinates";
import { isPlaceId, placeIdParts } from "./places";
import { isIdSegment, isMapAssetName } from "./source-ref";
import {
  MAP_LINK_SUBJECT_KINDS,
  MAP_PLACE_SHAPES,
  MAP_SOURCE_LIMITS,
  MAP_SOURCE_LOCALES,
  type LocalizedText,
  type MapAsset,
  type MapAssetKind,
  type MapAttribution,
  type MapLayer,
  type MapLink,
  type MapPlaceGeometry,
  type MapPlaceKind,
  type MapPlaceShape,
  type MapSource,
  type MapSourceIssue,
  type MapSourceIssueCode,
  type MapSourcePlace,
  type RasterSize,
  type VectorAsset,
} from "./source-model";

type Json = Record<string, unknown>;
export const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max: number = MAP_SOURCE_LIMITS.textLength): value is string =>
  typeof value === "string" && value.trim() !== "" && value.length <= max;
const isPositive = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= max;
const isInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isUnitPair = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every(isUnitCoordinate);
export const TOP_LEVEL = new Set(["$schema", "format", "catalogue", "id", "title", "attribution", "asset", "scale", "projection", "home", "layers", "kinds", "places", "entries", "holders", "links"]);
const SUBJECT = new RegExp(`^(?:${MAP_LINK_SUBJECT_KINDS.join("|")}):[a-z0-9]+(?:[.-][a-z0-9]+)*$`);
/** `{z}`, `{x}`, `{y}` placeholders between asset-name characters, under one directory level per slash. */
const TILE_TEMPLATE = /^(?:[a-z0-9_-]+\/)*(?:[a-z0-9_-]*\{[zxy]\}[a-z0-9_-]*\/)*[a-z0-9_-]*\{[zxy]\}[a-z0-9_-]*\.(?:webp|png|jpe?g)$/;

export class Collector {
  readonly issues: MapSourceIssue[] = [];
  add(path: string, code: MapSourceIssueCode) {
    this.issues.push({ path, code });
  }
}

export function localized(value: unknown, path: string, out: Collector, max: number = MAP_SOURCE_LIMITS.labelLength): LocalizedText | null {
  if (!isObject(value)) {
    out.add(path, "required");
    return null;
  }
  let ok = true;
  for (const locale of MAP_SOURCE_LOCALES) {
    if (!isText(value[locale], max)) {
      out.add(`${path}/${locale}`, "required");
      ok = false;
    }
  }
  for (const key of Object.keys(value)) {
    if (!(MAP_SOURCE_LOCALES as readonly string[]).includes(key)) {
      out.add(`${path}/${key}`, "unknown_property");
      ok = false;
    }
  }
  return ok ? { en: value.en as string, "zh-TW": value["zh-TW"] as string } : null;
}

export function attribution(value: unknown, out: Collector): MapAttribution | null {
  if (!isObject(value) || !isText(value.text) || !isText(value.licence)) {
    out.add("/attribution", "missing_attribution");
    return null;
  }
  if (value.url !== undefined && !(typeof value.url === "string" && /^https:\/\/[^\s]+$/.test(value.url))) {
    out.add("/attribution/url", "invalid_url");
    return null;
  }
  const { notice } = value;
  if (notice !== undefined && (typeof notice !== "string" || !notice.trim() || [...notice].length > MAP_SOURCE_LIMITS.noticeLength)) {
    out.add("/attribution/notice", "out_of_range");
    return null;
  }
  return { text: value.text, licence: value.licence, ...(value.url === undefined ? {} : { url: value.url as string }),
    ...(notice === undefined ? {} : { notice }) };
}

export function asset(value: unknown, out: Collector): MapAsset | null {
  if (!isObject(value)) {
    out.add("/asset", "required");
    return null;
  }
  const name = () => {
    if (isMapAssetName(value.name)) return value.name;
    out.add("/asset/name", "invalid_asset_name");
    return null;
  };
  if (value.preview !== undefined && value.kind !== "tiles" && value.kind !== "vector") out.add("/asset/preview", "unknown_property");
  switch (value.kind) {
    case "svg": {
      const file = name();
      if (!isMapFrame(value.frame)) out.add("/asset/frame", "invalid_frame");
      return file && isMapFrame(value.frame) ? { kind: "svg", name: file, frame: [...value.frame] as unknown as MapFrame } : null;
    }
    case "raster": {
      const file = name();
      const side = MAP_SOURCE_LIMITS.rasterSide;
      if (!isInteger(value.width, 1, side) || !isInteger(value.height, 1, side)) out.add("/asset", "invalid_frame");
      let variants: { name: string; width: number; height: number }[] | undefined;
      if (value.variants !== undefined) {
        if (!Array.isArray(value.variants) || value.variants.length > MAP_SOURCE_LIMITS.variants) {
          out.add("/asset/variants", Array.isArray(value.variants) ? "too_many" : "invalid_type");
          return null;
        }
        variants = [];
        for (const [index, variant] of value.variants.entries()) {
          if (!isObject(variant) || !isMapAssetName(variant.name) || !isInteger(variant.width, 1, side) || !isInteger(variant.height, 1, side)) {
            out.add(`/asset/variants/${index}`, "invalid_asset_name");
            return null;
          }
          variants.push({ name: variant.name, width: variant.width as number, height: variant.height as number });
        }
      }
      if (!file || !isInteger(value.width, 1, side) || !isInteger(value.height, 1, side)) return null;
      return { kind: "raster", name: file, width: value.width, height: value.height, ...(variants ? { variants } : {}) };
    }
    case "tiles": {
      const ok = typeof value.template === "string" && TILE_TEMPLATE.test(value.template) && !value.template.includes("..")
        && ["{z}", "{x}", "{y}"].every((part) => (value.template as string).includes(part));
      if (!ok) out.add("/asset/template", "invalid_asset_name");
      const sized = isInteger(value.tileSize, 64, 4096) && isInteger(value.width, 1, 1 << 24) && isInteger(value.height, 1, 1 << 24)
        && isInteger(value.maxZoom, 0, 24);
      if (!sized) out.add("/asset", "invalid_frame");
      const preview = previewSize(value.preview, out);
      return ok && sized
        ? {
          kind: "tiles", template: value.template as string, tileSize: value.tileSize as number,
          width: value.width as number, height: value.height as number, maxZoom: value.maxZoom as number,
          ...(preview ? { preview } : {}),
        }
        : null;
    }
    case "vector":
      return vectorAsset(value, out);
    default:
      out.add("/asset/kind", "unknown_asset_kind");
      return null;
  }
}

function previewSize(raw: unknown, out: Collector): RasterSize | undefined {
  if (raw === undefined) return undefined;
  if (!isObject(raw) || !isMapAssetName(raw.name)) out.add("/asset/preview", "invalid_asset_name");
  else if (!isInteger(raw.width, 1, MAP_SOURCE_LIMITS.rasterSide) || !isInteger(raw.height, 1, MAP_SOURCE_LIMITS.rasterSide)) {
    out.add("/asset/preview", "invalid_frame");
  } else if (Object.keys(raw).some(key => !["name", "width", "height"].includes(key))) out.add("/asset/preview", "unknown_property");
  else return { name: raw.name, width: raw.width, height: raw.height };
  return undefined;
}

/** An absolute https URL without credentials: a vector map's archive or pointer is never relative, http or local. */
export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000 || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const VECTOR_KEYS = ["kind", "format", "style", "pointer", "url", "width", "height", "dataMaxZoom", "displayMaxZoom", "preview"];

function vectorAsset(value: Json, out: Collector): VectorAsset | null {
  for (const key of Object.keys(value)) if (!VECTOR_KEYS.includes(key)) out.add(`/asset/${key}`, "unknown_property");
  if (value.format !== "pmtiles") out.add("/asset/format", "invalid");
  if (value.style !== "protomaps-v4") out.add("/asset/style", "invalid");
  // Exactly one of the archive itself or the pointer that names it.
  const located = (value.pointer === undefined) !== (value.url === undefined);
  if (!located) out.add("/asset", "required");
  for (const key of ["pointer", "url"] as const) if (value[key] !== undefined && !isHttpsUrl(value[key])) out.add(`/asset/${key}`, "invalid_url");
  const sized = isInteger(value.width, 1, 1 << 24) && isInteger(value.height, 1, 1 << 24)
    && isInteger(value.dataMaxZoom, 0, 24) && isInteger(value.displayMaxZoom, 0, 24) && value.displayMaxZoom >= value.dataMaxZoom;
  if (!sized) out.add("/asset", "invalid_frame");
  const preview = previewSize(value.preview, out);
  const ok = located && value.format === "pmtiles" && value.style === "protomaps-v4" && sized
    && (value.pointer === undefined || isHttpsUrl(value.pointer)) && (value.url === undefined || isHttpsUrl(value.url));
  if (!ok) return null;
  return {
    kind: "vector", format: "pmtiles", style: "protomaps-v4",
    ...(value.pointer === undefined ? {} : { pointer: value.pointer as string }),
    ...(value.url === undefined ? {} : { url: value.url as string }),
    width: value.width as number, height: value.height as number,
    dataMaxZoom: value.dataMaxZoom as number, displayMaxZoom: value.displayMaxZoom as number,
    ...(preview ? { preview } : {}),
  };
}

function list(value: unknown, path: string, out: Collector, max: number, required: boolean): unknown[] | null {
  if (value === undefined && !required) return [];
  if (!Array.isArray(value)) {
    out.add(path, required ? "required" : "invalid_type");
    return null;
  }
  if (value.length > max) {
    out.add(path, "too_many");
    return null;
  }
  return value;
}

export function layers(value: unknown, out: Collector): MapLayer[] {
  const items = list(value, "/layers", out, MAP_SOURCE_LIMITS.layers, false) ?? [];
  const seen = new Set<string>();
  const result: MapLayer[] = [];
  items.forEach((item, index) => {
    const at = `/layers/${index}`;
    if (!isObject(item)) return out.add(at, "invalid_type");
    if (!isIdSegment(item.id)) return out.add(`${at}/id`, "invalid_id");
    if (seen.has(item.id)) return out.add(`${at}/id`, "duplicate_id");
    seen.add(item.id);
    const label = localized(item.label, `${at}/label`, out);
    if (item.default !== undefined && typeof item.default !== "boolean") return out.add(`${at}/default`, "invalid_type");
    if (label) result.push({ id: item.id, label, default: item.default !== false });
  });
  return result;
}

export function kinds(value: unknown, out: Collector): MapPlaceKind[] {
  const items = list(value, "/kinds", out, MAP_SOURCE_LIMITS.kinds, true) ?? [];
  if (Array.isArray(value) && value.length === 0) out.add("/kinds", "required");
  const seen = new Set<string>();
  const result: MapPlaceKind[] = [];
  items.forEach((item, index) => {
    const at = `/kinds/${index}`;
    if (!isObject(item)) return out.add(at, "invalid_type");
    if (!isIdSegment(item.id)) return out.add(`${at}/id`, "invalid_id");
    if (seen.has(item.id)) return out.add(`${at}/id`, "duplicate_id");
    seen.add(item.id);
    if (!(MAP_PLACE_SHAPES as readonly unknown[]).includes(item.shape)) return out.add(`${at}/shape`, "invalid_type");
    if (typeof item.claimable !== "boolean") return out.add(`${at}/claimable`, "required");
    const label = localized(item.label, `${at}/label`, out);
    if (label) result.push({ id: item.id, shape: item.shape as MapPlaceShape, claimable: item.claimable, label });
  });
  return result;
}

function geometry(value: unknown, at: string, assetKind: MapAssetKind | null, out: Collector): MapPlaceGeometry | null | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value) || Object.keys(value).length !== 1) {
    out.add(at, "invalid_type");
    return null;
  }
  if ("svg" in value) {
    if (assetKind !== null && assetKind !== "svg") {
      out.add(`${at}/svg`, "svg_geometry_on_raster");
      return null;
    }
    if (!isText(value.svg, 200) || !/^[A-Za-z_][\w.:-]*$/.test(value.svg)) {
      out.add(`${at}/svg`, "invalid_id");
      return null;
    }
    return { svg: value.svg };
  }
  if ("polygon" in value) {
    const points = value.polygon;
    if (!Array.isArray(points) || points.length < 3 || points.length > MAP_SOURCE_LIMITS.polygonPoints) {
      out.add(`${at}/polygon`, Array.isArray(points) && points.length > MAP_SOURCE_LIMITS.polygonPoints ? "too_many" : "invalid_type");
      return null;
    }
    if (!points.every(isUnitPair)) {
      out.add(`${at}/polygon`, "out_of_range");
      return null;
    }
    return { polygon: points.map(([u, v]) => [u, v] as const) };
  }
  if ("circle" in value) {
    const circle = value.circle;
    if (!isObject(circle) || !Array.isArray(circle.centre) || typeof circle.radius !== "number") {
      out.add(`${at}/circle`, "invalid_type");
      return null;
    }
    if (!isUnitPair(circle.centre) || !isPositive(circle.radius, 1)) {
      out.add(`${at}/circle`, "out_of_range");
      return null;
    }
    return { circle: { centre: [circle.centre[0], circle.centre[1]], radius: circle.radius } };
  }
  out.add(at, "invalid_type");
  return null;
}

export function places(value: unknown, declared: ReadonlySet<string>, assetKind: MapAssetKind | null, out: Collector): MapSourcePlace[] {
  const items = list(value, "/places", out, MAP_SOURCE_LIMITS.places, true) ?? [];
  const seen = new Set<string>();
  const result: MapSourcePlace[] = [];
  items.forEach((item, index) => {
    const at = `/places/${index}`;
    if (!isObject(item)) return out.add(at, "invalid_type");
    const parts = placeIdParts(item.id);
    if (!parts) return out.add(`${at}/id`, "invalid_place_id");
    const id = item.id as string;
    if (seen.has(id)) return out.add(`${at}/id`, "duplicate_id");
    seen.add(id);
    if (typeof item.kind !== "string" || !declared.has(item.kind)) return out.add(`${at}/kind`, "unknown_kind");
    if (parts.kind !== item.kind) return out.add(`${at}/id`, "place_kind_mismatch");
    if (!Array.isArray(item.anchor) || item.anchor.length !== 2 || !item.anchor.every((part) => typeof part === "number")) {
      return out.add(`${at}/anchor`, "required");
    }
    if (!isUnitPair(item.anchor)) return out.add(`${at}/anchor`, "out_of_range");
    if (item.parent !== undefined && !isPlaceId(item.parent)) return out.add(`${at}/parent`, "invalid_place_id");
    const shape = geometry(item.geometry, `${at}/geometry`, assetKind, out);
    if (shape === null) return;
    for (const key of Object.keys(item)) {
      if (!["id", "kind", "anchor", "parent", "geometry"].includes(key)) out.add(`${at}/${key}`, "unknown_property");
    }
    result.push({
      id,
      kind: item.kind,
      anchor: [item.anchor[0], item.anchor[1]],
      ...(item.parent === undefined ? {} : { parent: item.parent as string }),
      ...(shape === undefined ? {} : { geometry: shape }),
    });
  });
  // Parents name places of the same source, after every place is known.
  const known = new Set(result.map((place) => place.id));
  items.forEach((item, index) => {
    if (isObject(item) && typeof item.parent === "string" && isPlaceId(item.parent)
      && (!known.has(item.parent) || item.parent === item.id)) {
      out.add(`/places/${index}/parent`, "unknown_parent");
    }
  });
  return result;
}

export function entries(value: unknown, out: Collector): LocalizedText | undefined | null {
  if (value === undefined) return undefined;
  if (!isObject(value)) {
    out.add("/entries", "invalid_type");
    return null;
  }
  let ok = true;
  for (const locale of MAP_SOURCE_LOCALES) {
    if (!isMapAssetName(value[locale])) {
      out.add(`/entries/${locale}`, "invalid_asset_name");
      ok = false;
    }
  }
  for (const key of Object.keys(value)) {
    if (!(MAP_SOURCE_LOCALES as readonly string[]).includes(key)) {
      out.add(`/entries/${key}`, "unknown_property");
      ok = false;
    }
  }
  return ok ? { en: value.en as string, "zh-TW": value["zh-TW"] as string } : null;
}

export function holders(value: unknown, out: Collector): MapSource["holders"] | null | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value) || Object.keys(value).some((key) => key !== "factions")) {
    out.add("/holders", "invalid_type");
    return null;
  }
  const factions = value.factions;
  if (factions === undefined) return {};
  if (isObject(factions) && Object.keys(factions).length === 1 && typeof factions.gameData === "string") {
    if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(factions.gameData)) {
      out.add("/holders/factions/gameData", "invalid_id");
      return null;
    }
    return { factions: { gameData: factions.gameData } };
  }
  if (isObject(factions) && Object.keys(factions).length === 1 && Array.isArray(factions.list)) {
    const seen = new Set<string>();
    const result: { id: string; name: LocalizedText }[] = [];
    for (const [index, item] of factions.list.entries()) {
      const at = `/holders/factions/list/${index}`;
      if (!isObject(item) || !isIdSegment(item.id)) {
        out.add(`${at}/id`, "invalid_id");
        return null;
      }
      if (seen.has(item.id)) {
        out.add(`${at}/id`, "duplicate_id");
        return null;
      }
      seen.add(item.id);
      const name = localized(item.name, `${at}/name`, out);
      if (!name) return null;
      result.push({ id: item.id, name });
    }
    return { factions: { list: result } };
  }
  out.add("/holders/factions", "invalid_type");
  return null;
}

export function links(value: unknown, known: ReadonlySet<string>, out: Collector): MapLink[] {
  const items = list(value, "/links", out, MAP_SOURCE_LIMITS.links, false) ?? [];
  const result: MapLink[] = [];
  items.forEach((item, index) => {
    const at = `/links/${index}`;
    if (!isObject(item)) return out.add(at, "invalid_type");
    if (typeof item.subject !== "string" || item.subject.length > 100 || !SUBJECT.test(item.subject)) {
      return out.add(`${at}/subject`, "invalid_subject");
    }
    if (!Array.isArray(item.places) || item.places.length === 0) return out.add(`${at}/places`, "required");
    const unknown = item.places.findIndex((place) => !isPlaceId(place) || !known.has(place));
    if (unknown >= 0) return out.add(`${at}/places/${unknown}`, "unknown_place");
    if (item.role !== undefined && !isIdSegment(item.role)) return out.add(`${at}/role`, "invalid_id");
    result.push({ subject: item.subject, places: [...item.places as string[]], ...(item.role === undefined ? {} : { role: item.role as string }) });
  });
  return result;
}
