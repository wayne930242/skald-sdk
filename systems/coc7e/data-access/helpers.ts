import type {
  ParsedOccupation,
  CalculatedAssets,
  CreditSettings,
  CreditPreset,
  CreditRange,
} from "@skald/system-coc7e/domain/types";
import { getCoc7eFamilyData } from "@skald/system-coc7e/data-access/family-data";
import { isOccupationOfEra } from "../domain/constants";
import { ERA_PRESET_META } from "../domain/era-tables";
import { evaluateFormulaSource } from "@skald/formula";

// ============================================================================
// Skill Point Calculation
// ============================================================================

/**
 * 計算職業技能點
 * 公式格式: =[edu] * 4 或 =[edu] * 2 + MAX([dex], [str]) * 2
 */
export function calculateOccupationSkillPoints(
  formula: string,
  attributes: Record<string, { value: number }>,
): number {
  if (!formula) return 0;

  const result = evaluateFormulaSource({
    formulaId: "coc7e.occupation.skill-points",
    source: formula,
    resultType: "number",
    character: Object.fromEntries(
      Object.entries(attributes).map(([fieldId, attribute]) => [
        fieldId,
        attribute.value,
      ]),
    ),
  });
  if (result.status === "error") {
    throw new Error(
      `Cannot compute occupation skill points formula (${result.error.category}): ${result.error.message}`,
    );
  }
  if (typeof result.value !== "number") {
    throw new Error("Occupation skill points formula did not return a number");
  }
  return Math.floor(result.value);
}

/**
 * 計算興趣技能點 (INT × 2)
 */
export function calculateInterestSkillPoints(
  attributes: Record<string, { value: number }>,
): number {
  const int = attributes.int?.value || 0;
  return int * 2;
}

// ============================================================================
// Data Lookups
// ============================================================================

/**
 * 根據職業名稱取得解析後的職業資料
 *
 * @param systemId - CoC 7e family System whose occupations are read (classic when omitted)
 */
export function getParsedOccupation(
  name: string,
  systemId?: string | null,
): ParsedOccupation | null {
  return (
    getCoc7eFamilyData(systemId).occupations.find(
      (occ) => occ.name === name,
    ) || null
  );
}

/**
 * The occupation of that name in the card's era (occupation ids are `<era>:<id>`), as the sheet's
 * occupation list offers it; a name the era does not list falls back to its first entry. The same
 * name may differ by era.
 */
export function getParsedOccupationForEra(
  name: string,
  era: string,
  systemId?: string | null,
): ParsedOccupation | null {
  const occupations = getCoc7eFamilyData(systemId).occupations;
  return (
    occupations.find((occ) => occ.name === name && isOccupationOfEra(occ.id, era)) ||
    occupations.find((occ) => occ.name === name) ||
    null
  );
}

/**
 * 根據信用評級和預設/時代計算資產
 * 支援固定值 (cash/assets) 和乘數公式 (cashMultiplier/assetsMultiplier)
 *
 * @param creditRating - 信用評級值
 * @param era - 時代標識（如 "1920s", "modern" 等）
 * @param creditSettings - 可選的自訂信用設定
 * @param systemId - CoC 7e family System whose credit tables are read (classic when omitted)
 */
export function calculateAssets(
  creditRating: number,
  era: string = "1920s",
  creditSettings?: CreditSettings,
  systemId?: string | null,
): CalculatedAssets {
  const eraPreset = buildCreditPresetFromEra(era, systemId);
  const eraIsDescriptionMode = eraPreset.mode === "description";

  // Description-native eras should always keep era-native
  // descriptive output, regardless of persisted credit settings.
  if (eraIsDescriptionMode) {
    return calculateAssetsFromEra(creditRating, era, systemId);
  }

  if (creditSettings) {
    return calculateAssetsFromPreset(creditRating, creditSettings, systemId);
  }

  // Default to era-native preset behavior.
  return calculateAssetsFromEra(creditRating, era, systemId);
}

export function buildCreditPresetFromEra(
  era: string,
  systemId?: string | null,
): CreditPreset {
  const ranges = getCoc7eFamilyData(systemId).creditRating;
  const fallbackEra = "1920s";

  const presetRanges: CreditRange[] = ranges.map((range) => {
    const eraValues = range.eras[era] || range.eras[fallbackEra];
    return {
      range: range.range,
      spendingLevel: eraValues?.spendingLevel ?? null,
      cashMultiplier: eraValues?.cashMultiplier,
      cash:
        eraValues?.cash === undefined || eraValues?.cash === null
          ? undefined
          : eraValues.cash,
      assetsMultiplier: eraValues?.assetsMultiplier,
      assets:
        eraValues?.assets === undefined || eraValues?.assets === null
          ? undefined
          : eraValues.assets,
    };
  });

  const hasFormulaValues = presetRanges.some((range) => {
    return (
      range.spendingLevel !== null ||
      range.cash !== undefined ||
      range.assets !== undefined ||
      typeof range.cashMultiplier === "number" ||
      typeof range.assetsMultiplier === "number"
    );
  });

  const meta = ERA_PRESET_META[era] || ERA_PRESET_META["1920s"];

  return {
    id: `era_${era}`,
    nameKey: "creditPreset.custom",
    currency: meta.currency,
    currencyPosition: meta.currencyPosition,
    mode: hasFormulaValues ? "formula" : "description",
    ranges: presetRanges,
  };
}

/**
 * 使用預設組合計算資產
 */
function calculateAssetsFromPreset(
  creditRating: number,
  settings: CreditSettings,
  systemId?: string | null,
): CalculatedAssets {
  const presets = getCoc7eFamilyData(systemId).creditPresets;
  // Get the preset
  let preset: CreditPreset | undefined;

  if (settings.presetId === "custom" && settings.customPreset) {
    preset = settings.customPreset;
  } else {
    preset = presets.find((p) => p.id === settings.presetId);
  }

  if (!preset) {
    // Fall back to first preset
    preset = presets[0];
  }

  // Find matching range
  for (const range of preset.ranges) {
    const [min, max] = range.range.includes("-")
      ? range.range.split("-").map(Number)
      : [Number(range.range), Number(range.range)];

    if (creditRating >= min && creditRating <= max) {
      return calculateFromRange(creditRating, range, preset);
    }
  }

  return {
    spendingLevel: null,
    cash: null,
    assets: null,
    descriptionKey: "",
    hasFormula: false,
    currency: preset.currency,
    currencyPosition: preset.currencyPosition,
  };
}

/**
 * 從 CreditRange 計算資產值
 */
function calculateFromRange(
  creditRating: number,
  range: CreditRange,
  preset: CreditPreset,
): CalculatedAssets {
  if (preset.mode === "description") {
    return {
      spendingLevel: null,
      cash: null,
      assets: null,
      descriptionKey: `creditRating.description.${range.range}`,
      descriptionText: range.description || undefined,
      hasFormula: false,
      currency: preset.currency,
      currencyPosition: preset.currencyPosition,
    };
  }

  // 計算現金：優先使用乘數，否則使用固定值
  let cash: number | string | null = range.cash ?? null;
  if (typeof range.cashMultiplier === "number") {
    cash = creditRating * range.cashMultiplier;
  }

  // 計算資產：優先使用乘數，否則使用固定值
  let assets: number | string | null = range.assets ?? null;
  if (typeof range.assetsMultiplier === "number") {
    assets = creditRating * range.assetsMultiplier;
  }

  const hasNumericSpending =
    typeof range.spendingLevel === "number" && range.spendingLevel !== 0;
  const hasNumericCash = typeof cash === "number" && cash !== 0;
  const hasNumericAssets = typeof assets === "number" && assets !== 0;
  const hasFormula = hasNumericSpending || hasNumericCash || hasNumericAssets;

  return {
    spendingLevel: range.spendingLevel,
    cash,
    assets,
    descriptionKey: `creditRating.description.${range.range}`,
    hasFormula,
    currency: preset.currency,
    currencyPosition: preset.currencyPosition,
  };
}

/**
 * 使用時代配置計算資產（原有邏輯）
 */
function calculateAssetsFromEra(
  creditRating: number,
  era: string,
  systemId?: string | null,
): CalculatedAssets {
  return calculateAssetsFromPreset(
    creditRating,
    {
      presetId: "custom",
      customPreset: buildCreditPresetFromEra(era, systemId),
    },
    systemId,
  );
}

// ============================================================================
// Data Utilities
// ============================================================================

/**
 * 從角色資料建立公式計算的 context
 */
export function buildFormulaContext(
  data: Record<string, unknown>,
): Record<string, number> {
  const context: Record<string, number> = {};

  for (const [key, value] of Object.entries(data)) {
    if (typeof value === "number") {
      context[key] = value;
    } else if (typeof value === "object" && value !== null) {
      const obj = value as Record<string, unknown>;
      if (typeof obj.value === "number") {
        context[key] = obj.value;
      }
      if (typeof obj.current === "number") {
        context[`${key}.current`] = obj.current;
        context[`${key}_current`] = obj.current;
      }
      if (typeof obj.max === "number") {
        context[`${key}.max`] = obj.max;
        context[`${key}_max`] = obj.max;
      }
    }
  }

  const skills = data.skills;
  if (Array.isArray(skills)) {
    const cthulhuMythos = skills.find((skill) => {
      if (!skill || typeof skill !== "object") return false;
      const id = (skill as { id?: unknown }).id;
      return id === "cthulhu_mythos" || id === "cthulhuMythos";
    }) as { value?: unknown } | undefined;

    const mythosValue =
      typeof cthulhuMythos?.value === "number" ? cthulhuMythos.value : 0;
    context.cthulhuMythos = mythosValue;
    context.cthulhu_mythos = mythosValue;
  }

  if (!Array.isArray(skills)) {
    context.cthulhuMythos = 0;
    context.cthulhu_mythos = 0;
  }

  return context;
}

/**
 * 根據路徑設定巢狀物件的值
 */
export function setValueByPath(
  obj: Record<string, unknown>,
  path: string,
  value: unknown,
): Record<string, unknown> {
  const parts = path.split(".");
  const result = { ...obj };
  let current: Record<string, unknown> = result;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!(part in current) || typeof current[part] !== "object") {
      current[part] = {};
    } else {
      current[part] = { ...(current[part] as Record<string, unknown>) };
    }
    current = current[part] as Record<string, unknown>;
  }

  current[parts[parts.length - 1]] = value;
  return result;
}
