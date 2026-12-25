import type { EraSpecialConfig } from "@skald/system-coc7e/domain/types";
import { BASE_ERA_OF, ERA_SPECIAL_CONFIG } from "./era-tables";

export { ERA_SPECIAL_CONFIG, ERA_TO_SKILL_MASTER_ID, ERAS, SCHEMA_TO_MASTER_SKILL_ID } from "./era-tables";

// ============================================================================
// Era Constants
// ============================================================================

/** The era `era` is built on, or `era` itself. */
export function baseEraOf(era: string): string {
  return BASE_ERA_OF[era] ?? era;
}

/** Whether the occupation id `<era>:<id>` is listed in `era`. */
export function isOccupationOfEra(occupationId: string, era: string): boolean {
  return occupationId.startsWith(`${baseEraOf(era)}:`);
}

/**
 * 檢查時代是否使用職業系統
 */
export function eraUsesOccupation(era: string): boolean {
  const config = ERA_SPECIAL_CONFIG[era];
  return config ? config.useOccupation : true;
}

/**
 * 取得時代的特殊配置
 */
export function getEraSpecialConfig(era: string): EraSpecialConfig | null {
  return ERA_SPECIAL_CONFIG[era] || null;
}
