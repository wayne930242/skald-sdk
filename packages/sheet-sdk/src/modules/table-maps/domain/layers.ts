/**
 * Map layers (ADR 0023 §補記：圖層): what the engine draws over the art, and where.
 *
 * The art's own layers, the core layers (turf, markers) and the layers providers contribute are all
 * `MapLayerSpec`s; the caller's choice turns them on and off. Everything here is pure: the feature
 * layer and the layer menu only draw what these functions decide.
 */
import type { MapFeature, MapFeatureRef, MapLayerSpec, MapNodeFeature, MapNodeStyle } from "@skald/sheet-sdk/modules/systems/domain/table-map-layers";
import { MIN_ZOOM } from "./map-camera";
import type { MapSource } from "./source-model";

/** Pushes nodes on (nearly) the same point apart so names fit, staying near their place. */
export function spread<T extends { x: number; y: number }>(points: readonly T[], gap: number): T[] {
  const moved = points.map((entry) => ({ ...entry }));
  for (let round = 0; round < 40; round++) {
    let changed = false;
    for (let i = 0; i < moved.length; i++) {
      for (let j = i + 1; j < moved.length; j++) {
        const a = moved[i];
        const b = moved[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= gap) continue;
        if (distance < 1e-6) {
          // The same point: fan out by order, deterministically.
          const angle = (j * 2.399963) % (2 * Math.PI);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          distance = 1;
        }
        const push = (gap - distance) / 2;
        a.x -= (dx / distance) * push;
        a.y -= (dy / distance) * push;
        b.x += (dx / distance) * push;
        b.y += (dy / distance) * push;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return moved;
}

/** Where the layer menu shows a layer: on the 地圖 tab, or on a map embedded in another tab. */
export type LayerContext = "tab" | "embed";

export const TURF_LAYER = "turf";
export const MARKERS_LAYER = "markers";
/** The table's journeys (ADR 0035), offered only where the host lends them. */
export const JOURNEYS_LAYER = "journeys";
export const artLayerId = (id: string) => `art:${id}`;

/** The source's own layers (its `<g id>`s), then turf and markers (and journeys when labelled), labelled by the caller. */
export function coreLayers(
  source: MapSource, locale: string,
  labels: { readonly turf: string; readonly markers: string; readonly journeys?: { readonly label: string; readonly legend?: MapLayerSpec["legend"] } },
): MapLayerSpec[] {
  const name = (label: Readonly<Record<string, string>>) => label[locale] ?? label.en ?? Object.values(label)[0] ?? "";
  return [
    ...source.layers.map((layer): MapLayerSpec => ({
      id: artLayerId(layer.id), origin: "art", label: name(layer.label), defaultOn: { tab: layer.default, embed: layer.default },
    })),
    { id: TURF_LAYER, origin: "core", label: labels.turf, defaultOn: { tab: true, embed: true } },
    { id: MARKERS_LAYER, origin: "core", label: labels.markers, defaultOn: { tab: true, embed: false } },
    ...(labels.journeys ? [{ id: JOURNEYS_LAYER, origin: "core" as const, label: labels.journeys.label, defaultOn: { tab: true, embed: false },
      ...(labels.journeys.legend ? { legend: labels.journeys.legend } : {}) }] : []),
  ];
}

/** The caller's choice over the defaults, as the set of layers shown. */
export function enabledLayers(
  layers: readonly MapLayerSpec[], context: LayerContext, choice: Readonly<Record<string, boolean>>,
): ReadonlySet<string> {
  return new Set(layers.filter((layer) => choice[layer.id] ?? layer.defaultOn[context]).map((layer) => layer.id));
}

/**
 * The features to draw: those of a shown layer, without the GM's own marks when they are off, without
 * a node or area on a place this map does not have, and without a line whose end was dropped.
 */
export function shownFeatures(
  features: readonly MapFeature[], enabled: ReadonlySet<string>, showGm: boolean, hasPlace: (placeId: string) => boolean,
): MapFeature[] {
  const kept = features.filter((feature) => enabled.has(feature.layer) && (showGm || !feature.gmOnly)
    && (feature.kind === "edge" || (feature.kind === "area" ? hasPlace(feature.placeId)
      : !("placeId" in feature.at) || hasPlace(feature.at.placeId))));
  const nodes = new Set(kept.filter((feature) => feature.kind === "node").map((feature) => feature.id));
  return kept.filter((feature) => feature.kind !== "edge" || (nodes.has(feature.from) && nodes.has(feature.to)));
}

/** Areas shown with this selection: those for every selection, and those for the selected ref. */
export function selectedAreas<T extends MapFeature>(features: readonly T[], selected: MapFeatureRef | null): T[] {
  return features.filter((feature) => feature.kind !== "area" || feature.whenSelected === null
    || (selected !== null && feature.whenSelected.kind === selected.kind && feature.whenSelected.id === selected.id));
}

/** A node's drawn radius in CSS px; its tap target is always `NODE_HIT_RADIUS`. */
export const nodeRadius = (style: MapNodeStyle) => 9 + Math.max(0, Math.min(1, style.size)) * 9;
export const NODE_HIT_RADIUS = 22;
/** The least distance between two nodes' centres, in CSS px. */
export const NODE_GAP = { wide: 64, phone: 44 } as const;
/** Zoom is rounded to this step before nodes are spread, so panning and small zooms recompute nothing. */
export const ZOOM_BUCKET = 0.25;
export const zoomBucket = (zoom: number) => Math.max(MIN_ZOOM, Math.floor(zoom / ZOOM_BUCKET) * ZOOM_BUCKET);

export interface PlacedNode {
  readonly feature: MapNodeFeature;
  /** In the art's own units. */
  readonly x: number;
  readonly y: number;
}

/**
 * Each node at its place's anchor (or its unit point), pushed apart until `gap` CSS px separate them
 * at `scale` CSS px per art unit. A node whose place is unknown is dropped.
 */
export function placeNodes(
  nodes: readonly MapNodeFeature[], resolve: (feature: MapNodeFeature) => { x: number; y: number } | null, scale: number, gap: number,
): PlacedNode[] {
  const at = nodes.flatMap((feature) => {
    const point = resolve(feature);
    return point ? [{ feature, x: point.x * scale, y: point.y * scale }] : [];
  });
  return spread(at, gap).map((node) => ({ feature: node.feature, x: node.x / scale, y: node.y / scale }));
}

/** Label font size in CSS px. */
export const LABEL_SIZE = 12;
const LABEL_HEIGHT = LABEL_SIZE + 4;

/** A label's width in CSS px: a CJK character is a full em, anything else a little over half. */
export function labelWidth(text: string): number {
  let width = 0;
  for (const char of text) width += (char.codePointAt(0) ?? 0) >= 0x2e80 ? LABEL_SIZE : LABEL_SIZE * 0.6;
  return width + 6;
}

export interface LabelCandidate {
  readonly id: string;
  readonly label: string;
  /** The node's centre and radius in CSS px. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface LabelBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** Where a node's label sits: centred under the node. */
export function labelBox(node: LabelCandidate): LabelBox {
  const width = labelWidth(node.label);
  return { x: node.x - width / 2, y: node.y + node.radius + 2, width, height: LABEL_HEIGHT };
}

export const overlaps = (a: LabelBox, b: LabelBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * What the drawn nodes cover, in the art's own units: each node's disc and, where it shows, its label.
 * The art's own labels (district names) under them give way, so no two names overlap.
 */
export function nodeCover(
  nodes: readonly PlacedNode[], labelled: ReadonlySet<string>, scale: number,
): LabelBox[] {
  return nodes.flatMap((node) => {
    const radius = nodeRadius(node.feature.style);
    const disc = { x: node.x - radius / scale, y: node.y - radius / scale, width: (2 * radius) / scale, height: (2 * radius) / scale };
    if (!labelled.has(node.feature.id)) return [disc];
    const box = labelBox({ id: node.feature.id, label: node.feature.label, x: node.x * scale, y: node.y * scale, radius });
    return [disc, { x: box.x / scale, y: box.y / scale, width: box.width / scale, height: box.height / scale }];
  });
}

/** From this zoom on, every node shows its label. */
export const ALL_LABELS_ZOOM = 2;

/**
 * The nodes whose labels show: the selected node, then its neighbours, then the largest nodes, each
 * only where its label overlaps none already shown; every label from `ALL_LABELS_ZOOM`.
 */
export function labelPlan(
  nodes: readonly LabelCandidate[], zoom: number, selected: string | null, neighbours: ReadonlySet<string> = new Set(),
): ReadonlySet<string> {
  if (zoom >= ALL_LABELS_ZOOM) return new Set(nodes.map((node) => node.id));
  const rank = (node: LabelCandidate) => node.id === selected ? 0 : neighbours.has(node.id) ? 1 : 2;
  const ordered = nodes.map((node, index) => ({ node, index }))
    .sort((a, b) => rank(a.node) - rank(b.node) || b.node.radius - a.node.radius || a.index - b.index);
  const shown = new Set<string>();
  const boxes: LabelBox[] = [];
  for (const { node } of ordered) {
    const box = labelBox(node);
    if (boxes.some((other) => overlaps(box, other))) continue;
    boxes.push(box);
    shown.add(node.id);
  }
  return shown;
}

export interface PopoverAnchor {
  /** CSS px from the map's top-left corner: the node's centre. */
  readonly x: number;
  readonly y: number;
  /** Above the node when there is room, else below. */
  readonly side: "top" | "bottom";
}

/**
 * Where a selected node's popover is anchored on screen: the node's art point at the current view,
 * kept inside the map; null when the node is out of view (the popover hides until it comes back).
 */
export function popoverAnchor(
  point: { readonly x: number; readonly y: number },
  visible: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  scale: number,
  room: number,
): PopoverAnchor | null {
  const x = (point.x - visible.x) * scale, y = (point.y - visible.y) * scale;
  const width = visible.width * scale, height = visible.height * scale;
  if (x < 0 || y < 0 || x > width || y > height) return null;
  return { x, y, side: y >= room ? "top" : "bottom" };
}

export interface PopoverPlacement {
  /** The card's top-left corner, in CSS px from the map's top-left corner. */
  readonly left: number;
  readonly top: number;
  readonly side: "top" | "bottom" | "left" | "right";
}

/**
 * Where a measured card goes: centred above its node `gap` px away when it fits, else below, else
 * beside it (right, then left), else on the roomier of above and below; then moved, if it must, to
 * stay `margin` px inside every edge of the map.
 */
export function placePopover(
  anchor: { readonly x: number; readonly y: number },
  card: { readonly width: number; readonly height: number },
  map: { readonly width: number; readonly height: number },
  gap: number,
  margin: number,
): PopoverPlacement {
  // A card larger than the map keeps its top-left corner in.
  const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));
  const across = (top: number, side: "top" | "bottom") =>
    ({ left: clamp(anchor.x - card.width / 2, margin, map.width - margin - card.width), top: clamp(top, margin, map.height - margin - card.height), side });
  const beside = (left: number, side: "left" | "right") =>
    ({ left, top: clamp(anchor.y - card.height / 2, margin, map.height - margin - card.height), side });
  const above = anchor.y - gap - card.height, below = anchor.y + gap;
  const right = anchor.x + gap, left = anchor.x - gap - card.width;
  if (above >= margin) return across(above, "top");
  if (below + card.height <= map.height - margin) return across(below, "bottom");
  if (right + card.width <= map.width - margin) return beside(right, "right");
  if (left >= margin) return beside(left, "left");
  return anchor.y >= map.height / 2 ? across(above, "top") : across(below, "bottom");
}
