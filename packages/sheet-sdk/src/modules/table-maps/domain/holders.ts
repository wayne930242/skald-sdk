/**
 * Turf holders (ADR 0023 §地圖來源契約, 持有者目錄): the factions a map's claims may name, from the
 * source's `holders.factions` (a list in the source itself, or a key of the table System's game
 * data), and how a place shows its holders: the control holder's colour, presence holders as
 * chips. A faction the catalogue does not know shows its id; an organization sheet the caller does
 * not read shows as "an organization".
 */
import type { MapHolderCatalogue, MapSource } from "./source-model";
import { isHolderSlug, type ClaimHolder, type TableMapClaim } from "./view";

type Localized = Readonly<Record<string, string>>;

export interface HolderFaction {
  readonly id: string;
  readonly name: Localized;
  /** A grouping id; its label is in `categories`. */
  readonly category: string | null;
  /** Hidden from the table's players (ADR 0024); only the GM's catalogue lists such a faction. */
  readonly hidden?: boolean;
}

export interface HolderCategory {
  readonly id: string;
  readonly name: Localized;
}

export interface FactionCatalogue {
  readonly categories: readonly HolderCategory[];
  readonly factions: readonly HolderFaction[];
  readonly byId: ReadonlyMap<string, HolderFaction>;
}

export const EMPTY_FACTIONS: FactionCatalogue = { categories: [], factions: [], byId: new Map() };

function localized(value: unknown): Localized | null {
  if (typeof value === "string" && value.trim() !== "") return { en: value };
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const entries = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "");
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

function catalogue(items: unknown, categoriesRaw: unknown): FactionCatalogue {
  const seen = new Set<string>();
  const factions = (Array.isArray(items) ? items : []).flatMap((item): HolderFaction[] => {
    if (typeof item !== "object" || item === null) return [];
    const entry = item as Record<string, unknown>;
    const name = localized(entry.name);
    if (!isHolderSlug(entry.id) || !name || seen.has(entry.id)) return [];
    seen.add(entry.id);
    return [{ id: entry.id, name, category: typeof entry.category === "string" ? entry.category : null }];
  });
  const categories = typeof categoriesRaw === "object" && categoriesRaw !== null && !Array.isArray(categoriesRaw)
    ? Object.entries(categoriesRaw).flatMap(([id, name]) => {
      const names = localized(name);
      return names ? [{ id, name: names }] : [];
    })
    : [];
  return { categories, factions, byId: new Map(factions.map((faction) => [faction.id, faction])) };
}

/**
 * The factions of a game-data entry: a list of `{ id, name, category? }`, or an object holding that
 * list under the entry's own key (`{ "factions": [...], "categories": {...} }`). Anything else is
 * read as no factions; a malformed faction is skipped.
 */
export function parseGameDataFactions(raw: unknown, key: string): FactionCatalogue {
  if (Array.isArray(raw)) return catalogue(raw, null);
  if (typeof raw !== "object" || raw === null) return EMPTY_FACTIONS;
  const root = raw as Record<string, unknown>;
  return catalogue(root[key], root.categories);
}

/** The faction catalogue a source lists itself; null when it points at game data (or has none). */
export function listedFactions(source: Pick<MapSource, "holders">): FactionCatalogue | null {
  const factions: MapHolderCatalogue | undefined = source.holders?.factions;
  if (!factions) return EMPTY_FACTIONS;
  return "list" in factions ? catalogue(factions.list, null) : null;
}

/** The game-data key a source's factions come from, if any. */
export function factionsGameDataKey(source: Pick<MapSource, "holders">): string | null {
  const factions = source.holders?.factions;
  return factions && "gameData" in factions ? factions.gameData : null;
}

/** The name in this locale, else English, else any. */
export function localName(name: Localized, locale: string): string {
  return name[locale] ?? name.en ?? Object.values(name)[0] ?? "";
}

export interface HolderNameLabels {
  /** An organization sheet the caller does not read. */
  readonly hiddenOrganization: string;
}

/** A holder's name for this caller: the organization's current name, the faction's in this locale, or the text. */
export function holderName(holder: ClaimHolder, factions: FactionCatalogue, locale: string, labels: HolderNameLabels): string {
  if (holder.kind === "organization") return holder.name ?? labels.hiddenOrganization;
  if (holder.kind === "faction") {
    const faction = factions.byId.get(holder.factionId);
    return faction ? localName(faction.name, locale) : holder.factionId;
  }
  return holder.text;
}

/** One string per holder (the server's uniqueness key without the visibility). */
export function holderKey(holder: ClaimHolder): string {
  if (holder.kind === "organization") return `organization:${holder.organizationId ?? "?"}`;
  if (holder.kind === "faction") return `faction:${holder.factionId}`;
  return `text:${holder.text}`;
}

export interface PlaceHolders {
  /** The control claim the map colours the place with: the public one, else (GM only) the GM-only one. */
  readonly control: TableMapClaim | null;
  /** Every other claim at the place, control claims of the other visibility included. */
  readonly others: readonly TableMapClaim[];
  /** The colour the place shows: the control holder's, else the first coloured claim's. */
  readonly colour: string | null;
}

/** How a place shows its claims. */
export function placeHolders(claims: readonly TableMapClaim[], placeId: string): PlaceHolders {
  const here = claims.filter((claim) => claim.placeId === placeId);
  const controls = here.filter((claim) => claim.role === "control");
  const control = controls.find((claim) => claim.visibility !== "gm") ?? controls[0] ?? null;
  const others = here.filter((claim) => claim !== control);
  const colour = control?.colour ?? here.find((claim) => claim.colour)?.colour ?? null;
  return { control, others, colour };
}

/** Place id → colour, for every place with a coloured claim. */
export function claimColours(claims: readonly TableMapClaim[]): ReadonlyMap<string, string> {
  const colours = new Map<string, string>();
  for (const placeId of new Set(claims.map((claim) => claim.placeId))) {
    const { colour } = placeHolders(claims, placeId);
    if (colour) colours.set(placeId, colour);
  }
  return colours;
}

/** Colours a GM picks from; the server accepts any #rrggbb. */
export const CLAIM_COLOURS = {
  red: "#8b2e2e",
  amber: "#b7791f",
  green: "#4f7a2c",
  teal: "#1f6f6b",
  blue: "#2e4f8b",
  violet: "#6b3f8b",
  grey: "#56606a",
  black: "#1f1f1f",
} as const;
export type ClaimColourName = keyof typeof CLAIM_COLOURS;
