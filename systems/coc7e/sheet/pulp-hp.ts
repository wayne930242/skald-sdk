// Pulp 規則的 HP：最大 HP 加倍。畫面與 `resource.follow` 要看到同一個上限，
// 所以加倍只在這裡做，renderer 與跟隨效果都呼叫它。

/** 該欄位在目前資料下是否套用 Pulp HP 加倍（只有 CoC 的 hp） */
export function isPulpHpField(
  fieldId: string,
  data: Record<string, unknown>,
): boolean {
  if (fieldId !== "hp") return false;
  const settings = data.pulpSettings as { pulpHp?: boolean } | undefined;
  return settings?.pulpHp === true;
}

/** 套用 Pulp HP 加倍後的上限；上限未知時維持未知 */
export function pulpAdjustedMax(
  fieldId: string,
  max: number | undefined,
  data: Record<string, unknown>,
): number | undefined {
  if (max === undefined) return undefined;
  return isPulpHpField(fieldId, data) ? max * 2 : max;
}
