import { compileScenario } from "@skald/sheet-sdk/modules/scenarios/domain/compile";
import { SCENARIO_SCHEMA, SCENARIO_SOURCE_SCHEMA } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { publicIssues, type ScenarioFiles } from "@skald/sheet-sdk/modules/scenarios/domain/public-submission";
import { coc7eFamilyPlugin } from "@skald/system-coc7e/plugin";
import { dnd5ePlugin } from "@skald/system-dnd5e/plugin";
import { fatePlugin } from "@skald/system-fate/plugin";
import { version } from "../package.json";

const systems = new Set([fatePlugin, dnd5ePlugin, coc7eFamilyPlugin].flatMap((plugin) => Object.keys(plugin.systems)));

/** No workflow commands, terminal escapes or extra output records from submitted text. */
export function diagnostic(message: string) {
  console.error("scenario: " + message.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replaceAll("##[", "# #[").slice(0, 1500));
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
