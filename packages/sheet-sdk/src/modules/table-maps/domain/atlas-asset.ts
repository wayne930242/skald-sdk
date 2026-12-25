export const atlasAssetName = (locale: string, mapId?: string) =>
  `${mapId ? `${mapId}.` : ""}atlas.${locale === "zh-TW" ? "zh-tw" : "en"}.json`;

export function atlasAssetLocale(name: string, mapId?: string) {
  return name === atlasAssetName("en", mapId) ? "en" : name === atlasAssetName("zh-TW", mapId) ? "zh-TW" : null;
}
