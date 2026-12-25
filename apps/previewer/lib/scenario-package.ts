import { SCENARIO_LIMITS as limits, type ScenarioIssue, type ScenarioIssueCode } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { idSchema } from "@skald/sheet-sdk/modules/scenarios/domain/schema-values";
import { classifyPackagePath, isSafePackagePath } from "@skald/sheet-sdk/modules/scenarios/domain/source";
import { readScenarioZipBounded, type ZipReadResult } from "@skald/sheet-sdk/modules/scenarios/domain/zip";

// The compressed upload limit is separate from the shared reader's inflated limit.
const archiveBytes = 26 * 1024 * 1024;
// Same exclusion as check-pack-files.ts, whose filesystem scanner cannot ship in a browser.
const packSchema = /"\$schema"\s*:\s*"skald\/(?:content-)?pack\/v\d+"|"\$?schema"\s*:\s*"skald\/system-pack\/v\d+"/;

export type ScenarioPreviewInput =
  | { kind: "zip"; file: File }
  | { kind: "files"; label: string; files: ReadonlyMap<string, Uint8Array> };

function refused(code: ScenarioIssueCode, path = "", detail?: string): ZipReadResult {
  const issue: ScenarioIssue = { severity: "error", code, path };
  if (detail) issue.detail = detail;
  return { files: null, issues: [issue] };
}

/** Only the archive reader owns its buffers. Snapshot caller-owned bytes before the first await. */
export async function readPreviewPackage(input: ScenarioPreviewInput, checkpoint: () => Promise<void>): Promise<ZipReadResult> {
  let source: ReadonlyMap<string, Uint8Array>;
  if (input.kind === "zip") {
    const { file } = input;
    if (file.size > archiveBytes) return refused("zip-too-large");
    try {
      const buffer = await file.arrayBuffer();
      if (buffer.byteLength !== file.size) return refused("zip-invalid");
      const zip = await readScenarioZipBounded(new Uint8Array(buffer), checkpoint);
      if (!zip.files) return zip;
      source = zip.files;
    } catch {
      return refused("zip-invalid");
    }
  } else {
    source = input.files;
  }

  if (source.size > limits.zipEntries) return refused("zip-entries");
  const files = new Map<string, Uint8Array>();
  const names = new Set<string>();
  const chapters = new Set<string>();
  let total = 0;
  let text = 0;
  let images = 0;
  for (const [path, bytes] of source) {
    if (!isSafePackagePath(path)) return refused("path-invalid", path);
    const file = classifyPackagePath(path);
    if (!file) return refused("unknown-file", path);
    if ("id" in file && !idSchema.safeParse(file.id).success) return refused("path-invalid", path);
    const name = path.toLowerCase();
    if (names.has(name)) return refused("zip-duplicate", path);
    names.add(name);
    if (file.kind === "chapter") {
      const key = `${file.locale}/${file.id}`;
      if (chapters.has(key)) return refused("duplicate-id", path, key);
      chapters.add(key);
    }
    total += bytes.length;
    if (total > limits.zipUncompressedBytes) return refused("zip-too-large", path);
    if (file.kind === "image") {
      if (++images > limits.images) return refused("limit", path, "images");
      if (bytes.length > limits.imageBytes) return refused("image-too-large", path, String(bytes.length));
    } else {
      text += bytes.length;
      if (bytes.length > limits.textFileBytes || text > limits.sourceBytes) return refused("source-too-large", path);
    }
    const owned = input.kind === "files" ? new Uint8Array(bytes) : bytes;
    if (path.endsWith(".json") && packSchema.test(new TextDecoder().decode(owned))) {
      return refused("unknown-file", path, "check:packs");
    }
    files.set(path, owned);
  }
  return { files, issues: [] };
}

/** Match ScenarioFiles.revision() over raw bytes, before text decoding or normalization. */
export async function packageRevision(files: ReadonlyMap<string, Uint8Array>, sortedPaths: readonly string[]) {
  const encoder = new TextEncoder();
  const parts = sortedPaths.flatMap((path) => {
    const bytes = files.get(path)!;
    return [encoder.encode(`${path}\0${bytes.length}\0`), bytes];
  });
  const input = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    input.set(part, offset);
    offset += part.length;
  }
  const digest = await crypto.subtle.digest("SHA-256", input);
  return `sha256:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
