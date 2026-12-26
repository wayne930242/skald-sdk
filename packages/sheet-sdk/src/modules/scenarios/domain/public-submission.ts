/**
 * The rules a scenario submitted to the public SDK must pass, shared by the SDK's pull request check
 * and the site that lists it: package paths and limits, no content packs, and CLA terms.
 */
import { createHash } from "node:crypto";
import type { CompileScenarioResult } from "./compile";
import { SCENARIO_LIMITS as limits } from "./document";
import { resolveScenarioSeedLicence } from "./import-package";
import { idSchema } from "./schema-values";
import { seedPackManifestSchema, SEED_PACK_MANIFEST_PATH } from "./seeds/source";
import { classifyPackagePath, isSafePackagePath, MANIFEST_PATH, parseYaml } from "./source";

export class ScenarioInputError extends Error {}

const PACK_SCHEMA = /"\$schema"\s*:\s*"skald\/(?:content-)?pack\/v\d+"|"\$?schema"\s*:\s*"skald\/system-pack\/v\d+"/;

export function containsPackSchema(json: string): boolean {
  return PACK_SCHEMA.test(json);
}

export function packageFile(path: string) {
  const file = isSafePackagePath(path) && classifyPackagePath(path);
  if (!file || ("id" in file && !idSchema.safeParse(file.id).success)) {
    throw new ScenarioInputError(`invalid-path: ${path}`);
  }
  return file;
}

/** Directories and Git trees get the same bounds as uploaded packages, before reading the bytes. */
export class ScenarioFiles {
  readonly files = new Map<string, Uint8Array>();
  private names = new Set<string>();
  private chapters = new Set<string>();
  private total = 0;
  private text = 0;
  private images = 0;

  add(path: string, size: number, read: () => Uint8Array) {
    const file = packageFile(path);
    const image = file.kind === "image";
    this.total += size;
    if (image) this.images++;
    else this.text += size;
    if (!Number.isSafeInteger(size) || size < 0 || size > (image ? limits.imageBytes : limits.textFileBytes)
      || this.total > limits.zipUncompressedBytes || this.files.size >= limits.zipEntries
      || this.images > limits.images || this.text > limits.sourceBytes) {
      throw new ScenarioInputError(`${path}: package limit exceeded`);
    }
    const name = path.toLowerCase();
    if (this.names.has(name)) throw new ScenarioInputError(`${path}: duplicate file`);
    this.names.add(name);
    if (file.kind === "chapter") {
      const key = `${file.locale}/${file.id}`;
      if (this.chapters.has(key)) throw new ScenarioInputError(`${path}: duplicate-id ${key}`);
      this.chapters.add(key);
    }
    const bytes = read();
    if (bytes.length !== size) throw new ScenarioInputError(`${path}: size changed`);
    if (path.endsWith(".json") && containsPackSchema(new TextDecoder().decode(bytes))) {
      throw new ScenarioInputError(`${path}: check:packs: pack files are not scenario data`);
    }
    this.files.set(path, bytes);
  }

  /** v1 has no author version field. Identify the exact input, including names and unused assets. */
  revision() {
    const hash = createHash("sha256");
    for (const path of [...this.files.keys()].sort()) {
      const bytes = this.files.get(path)!;
      hash.update(`${path}\0${bytes.length}\0`).update(bytes);
    }
    return `sha256:${hash.digest("hex")}`;
  }
}

const seedPath = `seeds/${SEED_PACK_MANIFEST_PATH}`;

/** Why a compiled submission in folder `id` cannot be published; compiler errors are reported apart. */
export function publicIssues({ document, meta, source }: CompileScenarioResult, id: string) {
  const issues: string[] = [];
  function terms(path: string, field: string, licence?: string | null) {
    if (licence && /-(nc|sa)-/.test(licence)) issues.push(`${path}: ${field} ${licence} (CLA §4: no NC or SA)`);
  }
  if (!meta) return issues;
  if (meta.key !== null && meta.key !== id) issues.push(`${MANIFEST_PATH}: key must match ${id}`);
  terms(MANIFEST_PATH, "licence", meta.licence);
  terms(MANIFEST_PATH, "derivedFrom.licence", meta.derivedFrom?.licence);
  if (document?.seedPack) {
    const pack = document.seedPack;
    const effective = resolveScenarioSeedLicence(pack, meta.licence);
    if (!effective) issues.push(`${seedPath}: unresolved licence`);
    terms(seedPath, pack.licence === "inherit" ? "licence (inherited)" : "licence", effective);
    terms(seedPath, "derivedFrom.licence", pack.derivedFrom?.licence);
  } else if (!document && source[seedPath]) {
    // Incompatible adaptations have no document. Name the offending source as well as the compiler error.
    const yaml = parseYaml(source[seedPath]);
    const pack = yaml.ok && seedPackManifestSchema.partial({ licence: true }).safeParse(yaml.value);
    if (pack && pack.success) {
      terms(seedPath, "licence", pack.data.licence ?? meta.licence);
      terms(seedPath, "derivedFrom.licence", pack.data.derivedFrom?.licence);
    }
  }
  return issues;
}
