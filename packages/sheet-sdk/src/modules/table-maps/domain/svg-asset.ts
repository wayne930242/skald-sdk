/**
 * The build check of an SVG base map (ADR 0023): run on the file as text, so it needs no DOM.
 */
import { parseViewBox } from "./coordinates";
import type { MapSource, MapSourceIssue } from "./source-model";

const UNSAFE_SVG = [
  /<script[\s>]/i,
  /<foreignObject[\s>]/i,
  /<(?:iframe|object|embed)[\s>]/i,
  /\son[a-z]+\s*=/i,
  /\s(?:xlink:)?href\s*=\s*["'](?!#)/i,
  /url\(\s*["']?(?!#)/i,
  /@import/i,
];

/**
 * Check an SVG base map against its source, as text (the build check and tests; the client also
 * sanitizes what it renders). It reports anything that could run or load (`unsafe_svg`), a viewBox
 * other than the source's frame, and places and layers whose element id is missing.
 */
export function checkSvgAsset(svg: string, source: MapSource): MapSourceIssue[] {
  const issues: MapSourceIssue[] = [];
  if (source.asset.kind !== "svg") return [{ path: "/asset/kind", code: "unknown_asset_kind" }];
  for (const pattern of UNSAFE_SVG) if (pattern.test(svg)) issues.push({ path: "/asset/name", code: "unsafe_svg" });
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  const viewBox = parseViewBox(/\sviewBox\s*=\s*["']([^"']*)["']/i.exec(root)?.[1]);
  const frame = source.asset.frame;
  if (!viewBox || viewBox.some((value, index) => value !== frame[index])) {
    issues.push({ path: "/asset/frame", code: "frame_mismatch" });
  }
  const ids = new Set([...svg.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]));
  const groups = new Set([...svg.matchAll(/<g\b[^>]*\sid\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]));
  source.places.forEach((place, index) => {
    if (place.geometry && "svg" in place.geometry && !ids.has(place.geometry.svg)) {
      issues.push({ path: `/places/${index}/geometry/svg`, code: "missing_svg_element" });
    }
  });
  source.layers.forEach((layer, index) => {
    if (!groups.has(layer.id)) issues.push({ path: `/layers/${index}/id`, code: "missing_svg_element" });
  });
  return issues;
}
