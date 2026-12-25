import { z } from "zod";
import { unitCoordinateSchema } from "./command-schema";
import { isUnitCoordinate, roundCoordinate, type NormalizedPoint } from "./coordinates";
import { inArea, type NamedPlayArea } from "./play-area";
import { projectMercator } from "./projection";
import type { MapProjection } from "./source-model";
import type { MarkerIcon } from "./view";

const name = z.string().refine((value) => !!value.trim() && [...value].length <= 160, "1–160 characters, not blank");
const placeLocation = z.strictObject({ place: name }).meta({ id: "NamedPlace" });
const point = z.strictObject({ u: unitCoordinateSchema, v: unitCoordinateSchema }).meta({ id: "MapPoint" });
const degrees = z.strictObject({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).meta({ id: "Degrees" });
const anchor = [point, placeLocation, degrees] as const;
export const mapLocation = z.union([...anchor, z.strictObject({ landmark: name, near: z.union(anchor).optional() })]).meta({ id: "MapLocation" });
export type Location = z.output<typeof mapLocation>;
export type Degrees = z.output<typeof degrees>;
export const normalizedName = (value: string) => value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();

export interface Candidate extends NormalizedPoint {
  readonly source: "point" | "place" | "earth" | "osm";
  readonly match: "coordinates" | "id" | "exact";
  readonly label: string;
  readonly lat?: number;
  readonly lon?: number;
  readonly placeId?: string;
  readonly parent?: string | null;
  readonly kind?: string;
  readonly claimable?: boolean;
  readonly distanceM?: number;
  readonly icon?: MarkerIcon;
}
export interface Located extends Candidate { readonly areaIds: string[] }
export type LocationStatus = "resolved" | "needs_choice" | "outside_map" | "outside_area" | "not_found" | "unsupported_map"
  | "unavailable" | "coverage_limited" | "rate_limited" | "place_required" | "conflicting_pin";
export interface Resolution {
  readonly mapId: string;
  readonly status: LocationStatus;
  readonly candidates: Located[];
  readonly truncated: boolean;
  readonly coverage: { radiusM: number; build?: string } | null;
  readonly attribution: string | null;
  readonly choiceFor?: "near";
}

export function geographicPoint(p: MapProjection, { lat, lon }: Degrees): NormalizedPoint | null {
  if (lon < p.west || lon > p.east || lat < p.south || lat > p.north) return null;
  const [u, v] = projectMercator(p, [lon, lat]);
  return isUnitCoordinate(u) && isUnitCoordinate(v) ? { u, v } : null;
}

export const refusal = (mapId: string, status: LocationStatus): Resolution =>
  ({ mapId, status, candidates: [], truncated: false, coverage: null, attribution: null });

/** Filter before revealing or limiting results. Areas overlap; a point still counts just once. */
export function scoped(mapId: string, candidates: Candidate[], areas: readonly NamedPlayArea[], areaId?: string): Resolution {
  const found: Located[] = [];
  for (const c of candidates) {
    if (!isUnitCoordinate(c.u) || !isUnitCoordinate(c.v)) return refusal(mapId, "outside_map");
    const at = { u: roundCoordinate(c.u), v: roundCoordinate(c.v) };
    const areaIds = areas.filter((a) => inArea(a, at)).map((a) => a.id);
    if (areaId ? areaIds.includes(areaId) : !areas.length || areaIds.length) found.push({ ...c, ...at, areaIds });
    if (found.length > 5) break;
  }
  // Cropping a neighbourhood must not silently turn two same-named POIs into an exact hit.
  const unique = found.length === 1 && (found[0].source !== "osm" || candidates.length === 1);
  const status = !candidates.length ? "not_found" : !found.length ? "outside_area" : unique ? "resolved" : "needs_choice";
  return { ...refusal(mapId, status), candidates: found.slice(0, 5), truncated: found.length > 5 };
}
