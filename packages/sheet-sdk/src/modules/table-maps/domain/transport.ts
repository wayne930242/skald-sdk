/**
 * How the 地圖 tab reaches its table (ADR 0023, the ADR 0015 T4b shape): one read, one command
 * call, the caller's invalidation channel and the table System's game data (for a source whose
 * factions live there). The session registers Skald's implementation with the tab's code; a host
 * without tables (the SDK previewer, a test) registers an in-memory one or none.
 */
import type { GeneratedMapManifest, TableMapCommand, TableMapsResult } from "./commands";
import type { MapVisibility } from "./view";
import type { MapScale } from "./scale";

export interface TableMapsInvalidation {
  readonly tableId: string;
  readonly userId: string;
  /** The React Query key the tab reads its view under: stale on every `invalidate` and every (re)join. */
  readonly queryKey: readonly unknown[];
  readonly enabled: boolean;
}

export interface TableMapsTransport {
  /** `table_maps_view` for the caller; `not_found` for someone the server shows nothing. */
  view(tableId: string): Promise<TableMapsResult<unknown>>;
  /** `table_maps_execute`; a failure without a server answer is `unavailable` and may be resent with the same id. */
  execute(tableId: string, operationId: string, command: TableMapCommand): Promise<TableMapsResult<Record<string, unknown>>>;
  /**
   * A hook: joins `table-maps:<table>:<user>` while mounted and enabled. A broadcast missed while
   * away is never replayed, so the view is reread after every join too.
   */
  useInvalidation(channel: TableMapsInvalidation): void;
  /** One entry of a System's game data; null when there is none or on failure. */
  gameData(systemSlug: string, key: string): Promise<unknown>;
  /**
   * A custom map's image: from the device when this device read it before
   * (ADR 0029), else through a signed URL that lives a minute, minted for the caller; null when the
   * caller may not read it or on failure.
   */
  customImage(path: string): Promise<Blob | null>;
  /**
   * The 256 px thumbnail of the custom map whose image is at `path` (the image's path, not the
   * thumbnail's), read like the image. Only for an asset whose view names a `thumbPath`; null on
   * failure. A host without thumbnails leaves it out and shows the image.
   */
  customThumb?(path: string): Promise<Blob | null>;
  /**
   * The picked file as an upload (ADR 0029): WebP of at most 4096 px a side at quality 0.82, with a
   * 256 px WebP thumbnail, made off the main thread. Skald's loads its encoder only when called. A
   * host without it uploads the file as picked (the server takes WebP only). Rejects with an Error
   * whose message is a `MapImagePrepareError` ("pixels": too many pixels to decode).
   */
  prepareMapImage?(file: Blob): Promise<PreparedMapUpload>;
  /** The caller's personal storage with `bytes` more; null when unknown or the host has none. */
  storageRoom?(bytes: number): Promise<StorageRoom | null>;
  /**
   * A GM runner's upload of a custom map, or of a generated one when the request carries its
   * `generation`; `onProgress` gets the share of the bytes sent (0..1).
   */
  uploadCustomMap(tableId: string, upload: CustomMapUploadRequest, onProgress?: (sent: number) => void): Promise<CustomMapUploadAnswer>;
}

/** What `prepareMapImage` made of a picked file. */
export interface PreparedMapUpload {
  readonly image: Blob;
  readonly width: number;
  readonly height: number;
  readonly thumb: Blob;
  readonly originalBytes: number;
}

/** The uploader's personal storage: exact bytes for the meter, rounded megabytes for the message. */
export interface StorageRoom {
  /** Room for the bytes asked about. */
  readonly allowed: boolean;
  readonly usedBytes: number;
  readonly limitBytes: number;
  readonly current: number;
  readonly limit: number;
  readonly tier: string;
}

export interface CustomMapUploadRequest {
  readonly file: Blob;
  /** Its thumbnail, when the host made one. */
  readonly thumb?: Blob;
  readonly title: string;
  readonly visibility: MapVisibility;
  /** The rights declaration the GM ticked, and the locale it was shown in. */
  readonly rights: string;
  readonly locale: "zh-TW" | "en";
  /** Resending the same id resends the same upload. */
  readonly operationId: string;
  /**
   * A generated map's recipe and initial places (the route's `generation` field); `file` is then
   * the draft's WebP. A resend keeps the same id, file, fields and manifest: the server answers it
   * with the first try's map, and refuses anything else sent under that id.
   */
  readonly generation?: GeneratedMapManifest;
  /** Applied after creating a generated map, not part of its replayable recipe. */
  readonly initialScale?: MapScale;
  /** The map to make it under (ADR 0029), on its landmark `placeId` or the table's marker `markerId` there (never both). */
  readonly parent?: { readonly mapId: string; readonly placeId: string | null; readonly markerId?: string | null };
}

/**
 * `map.create_generated` attaches only an object staged less than this long ago (spec
 * §儲存、權限、並發); past it, a resend needs a new operation id and so a new object.
 */
export const GENERATED_STAGE_ATTACH_MS = 50 * 60 * 1000;

/**
 * How long one generated upload may take before it counts as unanswered: well inside the gap
 * between the attach window and the hourly orphan purge of unattached objects.
 */
export const GENERATED_UPLOAD_TIMEOUT_MS = 3 * 60 * 1000;

export type CustomMapUploadAnswer =
  | { readonly ok: true; readonly mapId: string }
  /**
   * `error` is the route's code (`too_large`, `type`, `invalid`, `conflict`, `quota_exceeded`, …);
   * `unavailable` without an answer. `quota` comes with `quota_exceeded`.
   */
  | {
    readonly ok: false; readonly error: string; readonly detail?: string;
    readonly quota?: { readonly current: number; readonly limit: number; readonly tier: string };
  };
