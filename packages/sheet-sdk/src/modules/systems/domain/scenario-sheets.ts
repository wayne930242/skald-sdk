import type { LoadedSystem } from "@skald/types/system";

/** Authored check on a single sheet, not a serialized scenario format. */
export interface ScenarioSheetRoll {
  kind: "field" | "skill";
  id: string;
  file: string;
  path: string;
}

export interface ScenarioSheetDiagnostic {
  severity: "preserved" | "error";
  reason: string;
  file: string;
  path: string;
  value: unknown;
}

export interface ScenarioSheetConversion {
  source: LoadedSystem;
  target: LoadedSystem;
  compatibility?: "native-only";
  file: string;
  name: string;
  data: Record<string, unknown>;
  rolls: readonly ScenarioSheetRoll[];
}

export type ScenarioSheetConversionResult =
  | { ok: true; data: Record<string, unknown>; rolls: ScenarioSheetRoll[]; diagnostics: ScenarioSheetDiagnostic[] }
  | { ok: false; diagnostics: ScenarioSheetDiagnostic[] };

/** A pure converter also validates native imports for the systems it supports. */
export interface ScenarioSheetProvider {
  supports(source: string, target: string): boolean;
  convert(input: ScenarioSheetConversion): ScenarioSheetConversionResult;
}
