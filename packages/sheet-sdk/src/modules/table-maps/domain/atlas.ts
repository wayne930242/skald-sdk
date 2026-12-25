export type AtlasCoordinate = readonly [number, number];

export interface AtlasRegion {
  readonly id: string;
  readonly name: string;
  readonly anchor: AtlasCoordinate;
  readonly rings: readonly (readonly AtlasCoordinate[])[];
}

export interface AtlasPoint {
  readonly id: string;
  readonly name: string;
  readonly district: string | null;
  readonly anchor: AtlasCoordinate;
}

export interface AtlasLink {
  readonly faction: string;
  readonly role: "hq" | "turf";
  readonly places: readonly string[];
}

export interface MapAtlas {
  readonly mapId: string;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly districts: readonly AtlasRegion[];
  readonly landmarks: readonly AtlasPoint[];
  readonly links: readonly AtlasLink[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

function point(value: unknown): AtlasCoordinate | null {
  return Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    ? [value[0] as number, value[1] as number] : null;
}

/** `skald/map-atlas/v1`, under any earlier name of the format. */
const ATLAS_FORMAT = /^skald\/[a-z]+-atlas\/v1$/;

/** Narrows the served atlas; null for anything malformed (the tab then offers no map). */
export function parseMapAtlas(raw: unknown): MapAtlas | null {
  if (!isRecord(raw) || typeof raw.format !== "string" || !ATLAS_FORMAT.test(raw.format)) return null;
  const { mapId, title, width, height } = raw;
  if (!isText(mapId) || !isText(title) || typeof width !== "number" || typeof height !== "number" || width <= 0 || height <= 0) return null;
  if (!Array.isArray(raw.districts) || !Array.isArray(raw.landmarks) || !Array.isArray(raw.links)) return null;
  const districts: AtlasRegion[] = [];
  for (const entry of raw.districts) {
    if (!isRecord(entry) || !isText(entry.id) || !isText(entry.name) || !Array.isArray(entry.rings)) return null;
    const anchor = point(entry.anchor);
    const rings = entry.rings.map((ring) => (Array.isArray(ring) ? ring.map(point) : [null]));
    if (!anchor || rings.some((ring) => ring.length < 3 || ring.some((value) => value === null))) return null;
    districts.push({ id: entry.id, name: entry.name, anchor, rings: rings as AtlasCoordinate[][] });
  }
  const landmarks: AtlasPoint[] = [];
  for (const entry of raw.landmarks) {
    const anchor = isRecord(entry) ? point(entry.anchor) : null;
    if (!isRecord(entry) || !isText(entry.id) || !isText(entry.name) || !anchor) return null;
    landmarks.push({ id: entry.id, name: entry.name, district: isText(entry.district) ? entry.district : null, anchor });
  }
  const links: AtlasLink[] = [];
  for (const entry of raw.links) {
    if (!isRecord(entry) || !isText(entry.faction) || (entry.role !== "hq" && entry.role !== "turf")
      || !Array.isArray(entry.places) || !entry.places.every(isText)) return null;
    links.push({ faction: entry.faction, role: entry.role, places: entry.places as string[] });
  }
  return { mapId, title, width, height, districts, landmarks, links };
}
