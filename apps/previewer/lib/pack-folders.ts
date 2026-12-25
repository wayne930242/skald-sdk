import { execFile } from "node:child_process";
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { filesIn, folderState } from "./scenario-folders";

const TOOL = "packages/sheet-sdk/src/scripts/system-pack";
const EXAMPLE = `${TOOL}/example`;
const OWN = "system-packs";
const root = () => join(process.cwd(), "../..");

/** The author's own system packs in this checkout, the one changed last first, then the example. */
export function packFolders(): string[] {
  const drafts = lstatSync(join(root(), OWN), { throwIfNoEntry: false })?.isDirectory()
    ? readdirSync(join(root(), OWN), { withFileTypes: true }) : [];
  const own = drafts.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).flatMap(({ name }) => {
    const dir = `${OWN}/${name}`;
    const files = filesIn(join(root(), dir));
    return files.some(({ path }) => path === "system.json") ? [{ dir, changed: Math.max(...files.map((file) => file.changed)) }] : [];
  });
  return [...own.sort((a, b) => b.changed - a.changed).map(({ dir }) => dir), EXAMPLE];
}

export interface BuiltPack {
  state: string;
  /** The pack file, when it was built. */
  text?: string;
  /** What `bun run system-pack build` said: its errors, or its warnings about a pack it built. */
  problems: string[];
}

/** Builds a folder with the command the agent runs, so both read the same words. Null while the folder is still `seen`. */
export async function buildPackFolder(dir: string, seen: string | null): Promise<BuiltPack | null | undefined> {
  // A name from a page selects from the list and never forms a path.
  if (!packFolders().includes(dir)) return undefined;
  const state = folderState(filesIn(join(root(), dir)));
  if (state === seen) return null;
  const temporary = mkdtempSync(join(tmpdir(), "skald-pack-"));
  const out = join(temporary, "pack.json");
  try {
    const { failed, said } = await new Promise<{ failed: Error | null; said: string }>((done) => {
      execFile("bun", ["--no-env-file", `${TOOL}/cli.ts`, "build", dir, "--out", out], {
        cwd: root(), timeout: 60_000, maxBuffer: 16 * 1024 * 1024,
      }, (error, _, stderr) => done({ failed: error, said: stderr.trim() }));
    });
    const problems = said ? said.split("\n").map((line) => line.trim()) : [];
    if (!failed) return { state, text: readFileSync(out, "utf8"), problems };
    return { state, problems: problems.length ? problems : [failed.message] };
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
