import type { FateCharacterData } from "../../domain/character";
import { readFateAspects, readFateHarm } from "../../domain/normalize";
import type { FateTableCharacterAspect } from "../../sheet/table/table-bridge";

/**
 * The invokable aspects and consequences of a character card: persisted IDs only (the server
 * checks the same ones), text kept, and secret rows left out (display hiding, plan v2 C2).
 * `conditionName` names a condition nobody described, which is stored under its own key.
 */
export function fateCardAspects(characterId: string, characterName: string, data: FateCharacterData, conditionName?: (key: string) => string | undefined): FateTableCharacterAspect[] {
  const aspects = readFateAspects(data).rows
    .filter((row) => !row.secret && row.kind !== "boost" && row.text.trim() !== "")
    .map((row) => ({ characterId, characterName, aspectId: row.id, kind: row.kind, text: row.text.trim() }));
  const harm = readFateHarm(data);
  const injuries = [
    ...[...Object.values(harm.consequences), ...Object.values(harm.extraMild)].map((injury) => ({ injury, text: injury.text.trim() })),
    ...Object.entries(harm.conditions).map(([key, injury]) => ({ injury, text: (injury.text === key && conditionName?.(key)) || injury.text.trim() })),
  ].flatMap(({ injury, text }) => injury.metadata?.injuryId && text !== ""
    ? [{ characterId, characterName, aspectId: injury.metadata.injuryId, kind: "consequence" as const, text }]
    : []);
  return [...aspects, ...injuries];
}
