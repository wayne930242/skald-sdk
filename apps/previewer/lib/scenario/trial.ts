import { useEffect, useState } from "react";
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

export type Draft = Extract<ScenarioPreview, { ok: true }>;
export type Viewport = "phone" | "desktop";
export type Selection = { kind: keyof Examples } | { kind: "zip"; file: File };
export type ImageUrl = (assetPath: string) => string | undefined;

interface Trial {
  report: ScenarioPreview;
  imageUrl: ImageUrl;
}

export function checkExample(example: Example) {
  const encoder = new TextEncoder();
  const files = new Map(example.files.map(([name, text]) => [name, encoder.encode(text)]));
  for (const [name, data] of example.images) files.set(name, Uint8Array.from(atob(data), (char) => char.charCodeAt(0)));
  return previewScenario({ kind: "files", label: example.label, files }, SYSTEM_SLUGS);
}

/** The caller keys the trial by selection. A late read cannot publish a result or allocate URLs after cleanup. */
export function useTrial(selection: Selection, examples: Examples) {
  const [trial, setTrial] = useState<Trial>();
  useEffect(() => {
    let disposed = false;
    const urls = new Map<string, string>();
    const pending = selection.kind === "zip" ? previewScenario(selection, SYSTEM_SLUGS) : checkExample(examples[selection.kind]);
    void pending.then((report) => {
      if (disposed) return;
      if (report.ok) {
        for (const [path, { mime, bytes }] of report.images) {
          urls.set(path, URL.createObjectURL(new Blob([bytes], { type: mime })));
        }
      }
      setTrial({ report, imageUrl: (path) => urls.get(path) });
    });
    return () => {
      disposed = true;
      for (const url of urls.values()) URL.revokeObjectURL(url);
    };
  }, [examples, selection]);
  return trial;
}
