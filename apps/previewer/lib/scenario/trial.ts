import { useEffect, useState } from "react";
import { followFolder, type FolderLink } from "../follow-folder";
import type { FolderFiles } from "../scenario-folders";
import { previewScenario, type ScenarioPreview } from "../scenario-preview-input";
import { SYSTEM_SLUGS } from "../systems";

export interface Example {
  label: string;
  files: [string, string][];
  /** Base64, so the page can hand them to the browser as plain props. */
  images: [string, string][];
}

export interface Examples {
  dnd: Example;
  coc: Example;
  plain: Example;
  cited: Example;
}

/** Base64 of the exact scenario.yaml this local draft compiled, including its comments and line ends. */
export type Draft = Extract<ScenarioPreview, { ok: true }> & { manifest?: string };
export type Viewport = "phone" | "desktop";
export type Selection = { kind: keyof Examples } | { kind: "zip"; file: File } | { kind: "folder"; dir: string };
export type ImageUrl = (assetPath: string) => string | undefined;

interface Trial {
  report: ScenarioPreview;
  imageUrl: ImageUrl;
  /** A folder only: what the files say now, when `report` is still the last draft that compiled. */
  failed?: ScenarioPreview;
  /** A folder only. */
  live?: { checkedAt: Date; link: FolderLink };
}

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

export function checkExample(example: Example) {
  const encoder = new TextEncoder();
  const files = new Map(example.files.map(([name, text]) => [name, encoder.encode(text)]));
  for (const [name, data] of example.images) files.set(name, bytesOf(data));
  return previewScenario({ kind: "files", label: example.label, files }, SYSTEM_SLUGS);
}

async function checkFolder(dir: string, folder: FolderFiles): Promise<ScenarioPreview> {
  const label = `scenarios/${dir}`;
  const files = "files" in folder ? new Map(folder.files.map(([name, data]) => [name, bytesOf(data)])) : new Map<string, Uint8Array>();
  const report = await previewScenario({ kind: "files", label, files }, SYSTEM_SLUGS);
  if ("files" in folder) {
    const draft = { ...report, manifest: folder.files.find(([path]) => path === "scenario.yaml")?.[1] };
    return draft;
  }
  return { ...report, ok: false, document: null, meta: null, images: null, issues: [{ severity: "error", code: "source-too-large", path: "" }] };
}

/** The caller keys the trial by selection. A late read cannot publish a result or allocate URLs after cleanup. */
export function useTrial(selection: Selection, examples: Examples) {
  const [trial, setTrial] = useState<Trial>();
  useEffect(() => {
    let disposed = false;
    let urls = new Map<string, string>();
    const revoke = () => { for (const url of urls.values()) URL.revokeObjectURL(url); };
    const publish = (report: ScenarioPreview) => {
      if (disposed) return;
      const live = selection.kind === "folder" ? { checkedAt: new Date(), link: "watching" as const } : undefined;
      if (!report.ok) {
        // The author is in the middle of a change: the last good draft stays, with its place and open tab.
        setTrial((last) => last?.report.ok ? { ...last, failed: report, live } : { report, imageUrl: () => undefined, live });
        return;
      }
      const next = new Map<string, string>();
      for (const [path, { mime, bytes }] of report.images) {
        next.set(path, URL.createObjectURL(new Blob([bytes], { type: mime })));
      }
      revoke();
      urls = next;
      setTrial({ report, imageUrl: (path) => next.get(path), live });
    };
    let stop = () => {};
    if (selection.kind === "folder") {
      const { dir } = selection;
      const check = async (folder: FolderFiles) => publish(await checkFolder(dir, folder));
      stop = followFolder("/api/scenario-folder", dir, check, (link) => setTrial((last) =>
        last?.live && last.live.link !== link ? { ...last, live: { ...last.live, link } } : last));
    } else {
      void (selection.kind === "zip" ? previewScenario(selection, SYSTEM_SLUGS) : checkExample(examples[selection.kind])).then(publish);
    }
    return () => {
      disposed = true;
      stop();
      revoke();
    };
  }, [examples, selection]);
  return trial;
}
