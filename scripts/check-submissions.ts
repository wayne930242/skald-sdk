import { spawnSync } from "node:child_process";
import { SCENARIO_LIMITS } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { packageFile, ScenarioFiles, ScenarioInputError } from "@skald/sheet-sdk/modules/scenarios/domain/public-submission";
import { idSchema } from "@skald/sheet-sdk/modules/scenarios/domain/schema-values";
import { checkScenario, diagnostic } from "./scenario-report";

const root = "scenarios/submissions";
const sha = /^[0-9a-f]{40}$/;
const decoder = new TextDecoder("utf8", { fatal: true, ignoreBOM: true });

function git(...args: string[]) {
  const result = spawnSync("git", ["--no-replace-objects", ...args], { maxBuffer: SCENARIO_LIMITS.imageBytes + 1024 });
  if (result.status !== 0) throw new ScenarioInputError(`git ${args[0]} failed or exceeded the input limit`);
  return result.stdout;
}

function fields(...args: string[]) {
  const text = decoder.decode(git(...args));
  if (!text) return [];
  if (!text.endsWith("\0")) throw new ScenarioInputError("incomplete Git records");
  return text.slice(0, -1).split("\0");
}

/** With rename detection disabled a move is a deletion and an addition, even across roots. */
function changes(range: string) {
  const records = fields("diff", "--raw", "--no-renames", "--no-ext-diff", "--no-textconv", "--ignore-submodules=none", "-z", range, "--");
  const ids = new Set<string>();
  let code = false;
  for (let i = 0; i < records.length; i += 2) {
    const path = records[i + 1];
    if (!path) throw new ScenarioInputError("missing diff path");
    if (!/^scenarios(?:[\\/]|$)/i.test(path)) {
      code = true;
      continue;
    }
    const [, , id, ...parts] = path.split("/");
    if (!path.startsWith(`${root}/`) || !idSchema.safeParse(id).success) throw new ScenarioInputError(`invalid-path: ${path}`);
    try {
      packageFile(parts.join("/"));
    } catch {
      throw new ScenarioInputError(`invalid-path: ${path}`);
    }
    if (!/^:(?:000000|100644) (?:000000|100644) /.test(records[i])) {
      throw new ScenarioInputError(`${path}: only regular non-executable files are allowed`);
    }
    ids.add(id);
  }
  if (code && ids.size) throw new ScenarioInputError("mixed scenario and code changes: submit separate pull requests");
  return ids;
}

/** Inspect complete Git trees, never the candidate's checkout, attributes, filters or scripts. */
function snapshot(commit: string, directory: string) {
  const input = new ScenarioFiles();
  for (const row of fields("ls-tree", "--full-tree", "-rlz", commit, "--", `${directory}/`)) {
    const match = /^100644 blob ([0-9a-f]{40}) +([0-9]+)\t(.+)$/s.exec(row);
    if (!match || !match[3].startsWith(`${directory}/`)) throw new ScenarioInputError("invalid file or mode");
    input.add(match[3].slice(directory.length + 1), Number(match[2]), () => git("cat-file", "blob", match[1]));
  }
  return input;
}

async function check(args: string[]) {
  if (args.length < 2 || args.length > 3 || args.some((ref) => !sha.test(ref) || git("cat-file", "-t", ref).toString() !== "commit\n")) {
    throw new ScenarioInputError("expected a full commit SHA for base, head and optional test merge");
  }
  const [base, head, merge] = args;
  const ids = changes(`${base}...${head}`);
  if (merge) {
    const parents = git("rev-list", "--parents", "-1", merge).toString().trim();
    if (parents !== `${merge} ${base} ${head}`) throw new ScenarioInputError("unexpected test merge parents");
    const merged = changes(`${base}..${merge}`);
    if (ids.size !== merged.size || [...ids].some((id) => !merged.has(id))) {
      throw new ScenarioInputError("submission set changed in test merge; update the branch");
    }
  }
  if (!ids.size) return "code";
  // A deleted folder delists the scenario: nothing is left to check, but the PR may do nothing else.
  const removed = [...ids].filter((id) => !fields("ls-tree", "--full-tree", "-rz", "--name-only", head, "--", `${root}/${id}/`).length);
  if (removed.length && ids.size > 1) throw new ScenarioInputError("mixed removal: remove one submission in its own pull request");
  diagnostic(`submission ${head}; manual review required for asset rights, attribution and CLA §4`);
  let valid = true;
  for (const id of ids) {
    const dir = `${root}/${id}`;
    try {
      if (merge && git("diff", "--no-ext-diff", "--no-textconv", "--ignore-submodules=none", "--name-only", "-z", head, merge, "--", dir).length) {
        throw new ScenarioInputError("scenario changed in test merge; update the branch");
      }
      if (removed.includes(id)) {
        diagnostic(`${dir}: removed; merging delists the scenario`);
        continue;
      }
      const input = snapshot(head, dir);
      if (!await checkScenario(input, dir, id)) valid = false;
    } catch (error) {
      diagnostic(`${dir}: ${error}`);
      valid = false;
    }
  }
  if (!valid) throw new ScenarioInputError("submission refused");
  return "scenario";
}

if (import.meta.main) {
  try {
    // The workflow consumes only this fixed output, and only on success.
    console.log(`kind=${await check(process.argv.slice(2))}`);
  } catch (error) {
    diagnostic(String(error));
    process.exitCode = 1;
  }
}
