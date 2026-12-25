import { compileScenario, type CompileScenarioResult } from "@skald/sheet-sdk/modules/scenarios/domain/compile";
import { SCENARIO_SCHEMA, SCENARIO_SOURCE_SCHEMA } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { resolveScenarioSeedLicence } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { seedPackManifestSchema, SEED_PACK_MANIFEST_PATH } from "@skald/sheet-sdk/modules/scenarios/domain/seeds/source";
import { MANIFEST_PATH, parseYaml } from "@skald/sheet-sdk/modules/scenarios/domain/source";
import { coc7eFamilyPlugin } from "@skald/system-coc7e/plugin";
import { dnd5ePlugin } from "@skald/system-dnd5e/plugin";
import { fatePlugin } from "@skald/system-fate/plugin";
import { version } from "../package.json";
import type { ScenarioFiles } from "./scenario-files";

const systems = new Set([fatePlugin, dnd5ePlugin, coc7eFamilyPlugin].flatMap((plugin) => Object.keys(plugin.systems)));
const seedPath = `seeds/${SEED_PACK_MANIFEST_PATH}`;

/** No workflow commands, terminal escapes or extra output records from submitted text. */
export function diagnostic(message: string) {
  console.error("scenario: " + message.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replaceAll("##[", "# #[").slice(0, 1500));
}

function publicIssues({ document, meta, source }: CompileScenarioResult, id: string) {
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

export async function checkScenario(input: ScenarioFiles, directory: string, submissionId?: string) {
  diagnostic(`${directory}: SDK ${version}; format ${SCENARIO_SOURCE_SCHEMA} → ${SCENARIO_SCHEMA}; scenario ${input.revision()}`);
  // The shared compiler also re-reads its output with parseScenarioDocument. No provider substitutions.
  const result = await compileScenario(input.files);
  const { document, meta } = result;
  for (const { severity, code, path, line, detail } of result.issues) {
    diagnostic(`${directory}/${path}${line ? `:${line}` : ""}: ${severity} ${code}${detail ? ` ${detail}` : ""}`);
  }
  const seeds = document?.seedPack?.document;
  const referenced = new Set([meta?.system, ...Object.values(document?.sheets ?? {}).map((sheet) => sheet.system),
    seeds?.system, ...(seeds?.seeds ?? []).map((entry) => entry.system)]);
  for (const system of referenced) {
    if (system && !systems.has(system)) diagnostic(`warning missing-system: ${system} is not bundled`);
  }
  diagnostic("Skipped: system template fields, rule references, table settings and cross-system conversion. Scene boards require a provider.");
  const issues = submissionId ? publicIssues(result, submissionId) : [];
  for (const issue of issues) diagnostic(`${directory}/${issue}`);
  if (!document || !meta || issues.length) return false;
  diagnostic(`${directory}: source and references checked (${meta.locales.join(", ")}; ${meta.licence}).`);
  return true;
}
