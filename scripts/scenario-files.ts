import { createHash } from "node:crypto";
import { SCENARIO_LIMITS as limits } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { idSchema } from "@skald/sheet-sdk/modules/scenarios/domain/schema-values";
import { classifyPackagePath, isSafePackagePath } from "@skald/sheet-sdk/modules/scenarios/domain/source";
import { containsPackSchema } from "./check-pack-files";

export class ScenarioInputError extends Error {}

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
