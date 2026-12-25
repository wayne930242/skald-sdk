/**
 * Reads an uploaded package zip into a virtual file map (plan §3). The central directory is checked
 * before anything is inflated: entry count, names (no `..`, absolute paths or drives), symlinks,
 * encryption, methods and declared sizes. Inflation then streams in small slices against the
 * declared size and the total budget, so an archive that lies about its sizes stops early.
 */
import { Inflate } from "fflate";
import { SCENARIO_LIMITS, type ScenarioIssue, type ScenarioIssueCode } from "./document";

export interface ZipReadResult {
  files: Map<string, Uint8Array> | null;
  issues: ScenarioIssue[];
}

interface Entry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const SLICE = 4096;
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const nameDecoder = new TextDecoder("utf-8");

const issue = (code: ScenarioIssueCode, path = ""): ScenarioIssue => ({ severity: "error", code, path });
const refused = (...issues: ScenarioIssue[]): ZipReadResult => ({ files: null, issues });

/** Entry names macOS adds to archives, skipped rather than refused. */
const isMacMetadata = (name: string) => name.startsWith("__MACOSX/") || name === ".DS_Store" || name.endsWith("/.DS_Store");

function isSafeEntryName(name: string): boolean {
  if (name.length === 0 || name.length > 240 || name.startsWith("/") || /[\\:\u0000]/.test(name)) return false;
  return name.split("/").every((segment) => segment !== "." && segment !== ".." && SEGMENT.test(segment));
}

function findEndOfCentralDirectory(view: DataView): number {
  const last = view.byteLength - 22;
  for (let offset = last; offset >= Math.max(0, last - 0xffff); offset -= 1) {
    if (view.getUint32(offset, true) === EOCD) return offset;
  }
  return -1;
}

function readCentralDirectory(bytes: Uint8Array, view: DataView): { entries: Entry[]; issues: ScenarioIssue[] } {
  const end = findEndOfCentralDirectory(view);
  if (end < 0) return { entries: [], issues: [issue("zip-invalid")] };
  const disk = view.getUint16(end + 4, true);
  const centralDisk = view.getUint16(end + 6, true);
  const count = view.getUint16(end + 10, true);
  const offset0 = view.getUint32(end + 16, true);
  if (disk !== 0 || centralDisk !== 0 || count === 0xffff || offset0 === 0xffffffff) return { entries: [], issues: [issue("zip-unsupported")] };
  if (count > SCENARIO_LIMITS.zipEntries) return { entries: [], issues: [issue("zip-entries")] };

  const entries: Entry[] = [];
  const issues: ScenarioIssue[] = [];
  const names = new Set<string>();
  let offset = offset0;
  let declared = 0;
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== CENTRAL) return { entries: [], issues: [issue("zip-invalid")] };
    const madeBy = view.getUint16(offset + 4, true);
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const attributes = view.getUint32(offset + 38, true);
    const localOffset = view.getUint32(offset + 42, true);
    if (offset + 46 + nameLength > bytes.length) return { entries: [], issues: [issue("zip-invalid")] };
    const name = nameDecoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;

    if (isMacMetadata(name)) continue;
    if (!isSafeEntryName(name.replace(/\/$/, ""))) {
      issues.push(issue("zip-path", name));
      continue;
    }
    const unixMode = madeBy >> 8 === 3 ? attributes >>> 16 : 0;
    if ((unixMode & 0o170000) === 0o120000) {
      issues.push(issue("zip-symlink", name));
      continue;
    }
    if (name.endsWith("/")) continue;
    if (flags & 0x1 || (method !== 0 && method !== 8) || size === 0xffffffff || compressedSize === 0xffffffff) {
      issues.push(issue("zip-unsupported", name));
      continue;
    }
    if (names.has(name)) {
      issues.push(issue("zip-duplicate", name));
      continue;
    }
    names.add(name);
    declared += size;
    entries.push({ name, method, compressedSize, size, localOffset });
  }
  if (declared > SCENARIO_LIMITS.zipUncompressedBytes) issues.push(issue("zip-too-large"));
  return { entries, issues };
}

class Overflow extends Error {}

/** Compressed slices inflated between two pauses of a bounded read. */
const SLICES_PER_PAUSE = 64;

/** Inflates one entry, refusing output beyond its declared size; pauses every few slices. */
function* inflateEntry(data: Uint8Array, size: number): Generator<void, Uint8Array | "too-large" | "invalid"> {
  const out = new Uint8Array(size);
  let written = 0;
  const inflate = new Inflate((chunk) => {
    if (written + chunk.length > size) throw new Overflow();
    out.set(chunk, written);
    written += chunk.length;
  });
  try {
    let slices = 0;
    for (let start = 0; start < data.length; start += SLICE) {
      inflate.push(data.subarray(start, start + SLICE), start + SLICE >= data.length);
      slices += 1;
      if (slices % SLICES_PER_PAUSE === 0) yield;
    }
    if (data.length === 0) inflate.push(new Uint8Array(0), true);
  } catch (error) {
    return error instanceof Overflow ? "too-large" : "invalid";
  }
  return written === size ? out : "invalid";
}

/** Drops one folder every entry shares, as zips made from a folder have, when the root has no manifest. */
function stripSharedFolder(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  const paths = [...files.keys()];
  const first = paths[0]?.split("/")[0];
  if (!first || paths.some((path) => !path.startsWith(`${first}/`))) return files;
  return new Map([...files].map(([path, bytes]) => [path.slice(first.length + 1), bytes]));
}

/** The read, as steps: it pauses after each entry and every few inflated slices. */
function* readZip(bytes: Uint8Array): Generator<void, ZipReadResult> {
  if (bytes.length < 22) return refused(issue("zip-invalid"));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { entries, issues } = readCentralDirectory(bytes, view);
  if (issues.length) return refused(...issues);

  const files = new Map<string, Uint8Array>();
  for (const entry of entries) {
    const local = entry.localOffset;
    if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL) return refused(issue("zip-invalid", entry.name));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + entry.compressedSize > bytes.length) return refused(issue("zip-invalid", entry.name));
    const data = bytes.subarray(start, start + entry.compressedSize);
    if (entry.method === 0) {
      if (entry.compressedSize !== entry.size) return refused(issue("zip-invalid", entry.name));
      files.set(entry.name, data.slice());
      continue;
    }
    const inflated = yield* inflateEntry(data, entry.size);
    if (inflated === "too-large") return refused(issue("zip-too-large", entry.name));
    if (inflated === "invalid") return refused(issue("zip-invalid", entry.name));
    files.set(entry.name, inflated);
    yield;
  }
  return { files: files.has("scenario.yaml") ? files : stripSharedFolder(files), issues: [] };
}

export function readScenarioZip(bytes: Uint8Array): ZipReadResult {
  const steps = readZip(bytes);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/**
 * The same read, awaiting `checkpoint` at each pause so a server can serve other requests and stop
 * at a deadline; whatever `checkpoint` throws ends the read.
 */
export async function readScenarioZipBounded(bytes: Uint8Array, checkpoint: () => Promise<void>): Promise<ZipReadResult> {
  const steps = readZip(bytes);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    await checkpoint();
  }
}
