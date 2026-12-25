import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { ScenarioPreviewer } from "../../../lib/scenario/previewer";
import type { Example } from "../../../lib/scenario/trial";
import { scenarioFolders } from "../../../lib/scenario-folders";

// Static inputs only. Neither route parameters nor browser file names select a filesystem path.
const files = [
  "scenario.yaml", "sheets/pilot.json",
  "en/chapters/01-crossing.md", "en/npcs/pilot.md",
  "zh-TW/chapters/01-crossing.md", "zh-TW/npcs/pilot.md",
];

function example(key: "low-tide" | "low-tide-cited", styles: string[] = [], images: string[] = []): Example {
  const label = `scenarios/examples/${key}`;
  const read = (file: string, encoding: "utf8" | "base64"): [string, string] =>
    [file, readFileSync(join(process.cwd(), "../..", label, file), encoding)];
  return {
    label,
    files: [...files, ...styles].map((file) => read(file, "utf8")),
    images: images.map((file) => read(file, "base64")),
  };
}

/** A whole sample scenario, every file of its folder. */
function sample(key: "dnd-aid-the-elderly" | "coc-in-a-different-light"): Example {
  const label = `scenarios/examples/${key}`;
  const root = join(process.cwd(), "../..", label);
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    // A file manager may leave a hidden file such as .DS_Store in the folder.
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
  const read = (encoding: "utf8" | "base64", images: boolean) => paths
    .filter((file) => file.startsWith("images/") === images)
    .map((file): [string, string] => [file, readFileSync(join(root, file), encoding)]);
  return { label, files: read("utf8", false), images: read("base64", true) };
}

export default function ScenarioPage() {
  const plain = example("low-tide", ["promotion/letter.css"], ["images/low-tide-cover.webp"]);
  return <ScenarioPreviewer folders={scenarioFolders()} examples={{
    dnd: sample("dnd-aid-the-elderly"), coc: sample("coc-in-a-different-light"), plain, cited: example("low-tide-cited"),
  }} />;
}
