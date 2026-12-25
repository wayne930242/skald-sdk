import type { SelectOption } from "@skald/types/schema";
import type { EraSpecialConfig } from "./types";

/** The family's era and skill id tables; `./constants.ts` reads and re-exports them. */

/** The eras a sheet can be set in; labels are message keys. */
export const ERAS: SelectOption[] = [{ value: "1920s", label: "{{i18n:era.1920s}}" }];

/** Era id → the era id in the skills master (`data/coc7e/skills-master.json`). */
export const ERA_TO_SKILL_MASTER_ID: Record<string, string> = { "1920s": "1920s" };

/** Eras that read another era's occupations. */
export const BASE_ERA_OF: Readonly<Record<string, string>> = {};

/** Eras without occupations. */
export const ERA_SPECIAL_CONFIG: Record<string, EraSpecialConfig> = {};

/** The currency an era's money is shown in. */
export const ERA_PRESET_META: Record<string, { currency: string; currencyPosition: "prefix" | "suffix" }> = {
  "1920s": { currency: "$", currencyPosition: "prefix" },
};

/** Eras whose sheet has a life event. */
export const LIFE_EVENT_ERAS: ReadonlySet<string> = new Set();

/** What stands in for occupations in an era (`EraSpecialConfig`) → the card's flag for it. */
export const ERA_ALTERNATIVE_FLAGS: Readonly<Record<string, string>> = { free: "usesFreeSkillPoints" };

/** Older skill ids a sheet may hold → their id in the skills master. */
export const SCHEMA_TO_MASTER_SKILL_ID: Record<string, string> = {};
