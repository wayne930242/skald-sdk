/**
 * A scenario package's `scene-boards/<id>.json` (ADR 0017 §6c): checked by the board System's
 * provider through a port composition hands in, so this domain imports no plugin.
 */
import { exceedsDepth, hasProtoKey } from "./blocks-schema";
import { SCENARIO_LIMITS, type ScenarioIssueCode } from "./document";

/** What a scene board check reports: the normalized envelope, or why it was refused. */
export type ScenarioSceneBoardCheckResult =
  | { ok: true; envelope: { schema: string; system: string; board: unknown } }
  | { ok: false; reason: "no-provider" | "invalid"; detail?: string };

export type ScenarioSceneBoardCheck = (raw: unknown) => ScenarioSceneBoardCheckResult;

type SceneBoardReport = (code: ScenarioIssueCode, path: string, line?: number, detail?: string) => void;

/** A scene board file through the injected provider check; null when it is refused. */
export function checkSceneBoardFile(path: string, text: string, check: ScenarioSceneBoardCheck | undefined, system: string | null, report: SceneBoardReport): unknown {
  if (!check) {
    report("scene-board-unsupported", path, undefined, "no scene board provider is registered");
    return null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    report("scene-board-invalid", path, undefined, "json");
    return null;
  }
  if (exceedsDepth(raw, SCENARIO_LIMITS.sheetDepth) || hasProtoKey(raw)) {
    report("scene-board-invalid", path, undefined, "shape");
    return null;
  }
  const checked = check(raw);
  if (!checked.ok) {
    if (checked.reason === "no-provider") report("scene-board-unsupported", path, undefined, checked.detail ?? "no scene board provider for this system");
    else report("scene-board-invalid", path, undefined, checked.detail);
    return null;
  }
  if (system && checked.envelope.system !== system) {
    report("scene-board-system-mismatch", path, undefined, checked.envelope.system);
    return null;
  }
  return checked.envelope;
}
