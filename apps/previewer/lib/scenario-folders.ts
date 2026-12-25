import { lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { SCENARIO_LIMITS } from "@skald/sheet-sdk/modules/scenarios/domain/document";

const scenarios = () => join(process.cwd(), "../..", "scenarios");
const MANIFEST = "scenario.yaml";

/** The author's own scenarios in this checkout, such as `drafts/last-ferry`. */
function ownFolders(): string[] {
  const root = scenarios();
  const names = (dir: string) => readdirSync(join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((entry) => entry.name);
  return names("").filter((group) => group !== "examples")
    .flatMap((group) => [group, ...names(group).map((name) => `${group}/${name}`)])
    .filter((dir) => lstatSync(join(root, dir, MANIFEST), { throwIfNoEntry: false })?.isFile());
}

/** Those folders, the one whose files changed last first. */
export const scenarioFolders = (): string[] => ownFolders()
  .map((dir) => ({ dir, changed: Math.max(...filesIn(join(scenarios(), dir)).map(({ changed }) => changed)) }))
  .sort((a, b) => b.changed - a.changed)
  .map(({ dir }) => dir);

/** Where one of those folders is, or undefined: a name from a page selects from the list and never forms a path. */
export const scenarioFolder = (dir: string) => ownFolders().includes(dir) ? join(scenarios(), dir) : undefined;

export type FolderFiles =
  | { state: string; files: [path: string, base64: string][] }
  | { state: string; tooLarge: true };

/** Every file under `root`. Links, to a file or a folder, and hidden files, such as an editor's, are left out. */
export function filesIn(root: string) {
  // Not `recursive`: that also reads the folders behind links.
  const under = (folder: string): { absolute: string; path: string; size: number; changed: number }[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const absolute = join(folder, entry.name);
      if (entry.name.startsWith(".")) return [];
      if (entry.isDirectory()) return under(absolute);
      const stat = entry.isFile() && statSync(absolute, { throwIfNoEntry: false });
      return stat ? [{ absolute, path: relative(root, absolute).split(sep).join("/"), size: stat.size, changed: stat.mtimeMs }] : [];
    });
  return under(root).sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** Changes when a file is added, removed or saved. */
export const folderState = (files: ReturnType<typeof filesIn>) => files.map(({ path, size, changed }) => `${path}:${size}:${changed}`).join("|");

/** Every file of a folder, or null while its state is still `seen`. */
export function readScenarioFolder(dir: string, seen: string | null): FolderFiles | null | undefined {
  const root = scenarioFolder(dir);
  if (!root) return undefined;
  const found = filesIn(root);
  const state = folderState(found);
  if (state === seen) return null;
  if (found.length > SCENARIO_LIMITS.zipEntries
    || found.reduce((sum, { size }) => sum + size, 0) > SCENARIO_LIMITS.zipUncompressedBytes) return { state, tooLarge: true };
  return { state, files: found.map(({ absolute, path }) => [path, readFileSync(absolute, "base64")]) };
}
