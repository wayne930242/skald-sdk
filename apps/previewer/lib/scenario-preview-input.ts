import { compileScenario, type CompileScenarioResult, type ScenarioMeta } from "@skald/sheet-sdk/modules/scenarios/domain/compile";
import {
  SCENARIO_SCHEMA, SCENARIO_SOURCE_SCHEMA, scenarioImage, type ImageMime, type ScenarioDocument, type ScenarioIssue,
} from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { version as sdkVersion } from "../../../package.json";
import { packageRevision, readPreviewPackage, type ScenarioPreviewInput } from "./scenario-package";

export type { ScenarioPreviewInput } from "./scenario-package";

const skippedChecks = Object.freeze(["template-fields", "rule-references", "table-settings", "cross-system-conversion"] as const);

interface PreviewReport {
  label: string;
  sdkVersion: string;
  sourceSchema: typeof SCENARIO_SOURCE_SCHEMA;
  documentSchema: typeof SCENARIO_SCHEMA;
  files: readonly string[];
  issues: readonly ScenarioIssue[];
  skippedChecks: typeof skippedChecks;
  missingSystems: readonly string[];
}

export interface ScenarioPreviewImage {
  mime: ImageMime;
  bytes: Uint8Array<ArrayBuffer>;
}

export type ScenarioPreview = PreviewReport & (
  | { ok: true; revision: string; document: ScenarioDocument; meta: ScenarioMeta; images: ReadonlyMap<string, ScenarioPreviewImage> }
  | { ok: false; revision: string | null; document: null; meta: null; images: null }
);

function missingSystems({ document, meta }: CompileScenarioResult, catalog: ReadonlySet<string>) {
  const pack = document?.seedPack?.document;
  const referenced = new Set([meta?.system, ...Object.values(document?.sheets ?? {}).map((sheet) => sheet.system),
    pack?.system, ...(pack?.seeds ?? []).map((seed) => seed.system)]);
  return [...referenced].filter((slug): slug is string => !!slug && !catalog.has(slug));
}

/** A local trial, never a submission or a template check. The caller owns display and URL lifetime. */
export async function previewScenario(input: ScenarioPreviewInput, systemSlugs: readonly string[]): Promise<ScenarioPreview> {
  const catalog = new Set(systemSlugs);
  const label = input.kind === "zip" ? input.file.name : input.label;
  const report: PreviewReport = {
    label, sdkVersion, sourceSchema: SCENARIO_SOURCE_SCHEMA, documentSchema: SCENARIO_SCHEMA,
    files: [], issues: [], skippedChecks, missingSystems: [],
  };
  let revision: string | null = null;
  const failure = (issues: readonly ScenarioIssue[]): ScenarioPreview => ({
    ...report, ok: false, issues, revision, document: null, meta: null, images: null,
  });
  let lastPause = performance.now();
  const checkpoint = async () => {
    if (performance.now() - lastPause < 16) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    lastPause = performance.now();
  };
  try {
    const { files, issues } = await readPreviewPackage(input, checkpoint);
    if (!files) return failure(issues);
    report.files = [...files.keys()].sort();
    revision = await packageRevision(files, report.files);
    const result = await compileScenario(files, { checkpoint });
    report.missingSystems = missingSystems(result, catalog);
    const { document, meta } = result;
    if (!document || !meta) return failure(result.issues);
    const images = new Map<string, ScenarioPreviewImage>();
    for (const { name, mime } of result.assets) {
      const { assetPath } = scenarioImage(document, name)!;
      images.set(assetPath, { mime, bytes: new Uint8Array(files.get(`images/${name}`)!) });
    }
    return { ...report, ok: true, revision, document, meta, images, issues: result.issues };
  } catch {
    return failure([{ severity: "error", code: "parse-failed", path: "" }]);
  }
}
