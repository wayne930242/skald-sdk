import { copyListSeparator } from "@skald/sheet-sdk/i18n/copy-separators";
import { text } from "./values";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

interface AttackText { name: string; damageType: string; mastery: string; notes: string }
interface SnapshotCatalog {
  attacks: Record<string, AttackText>;
  options: Record<string, Record<string, string>>;
}
export interface SnapshotLabels { target: SnapshotCatalog; other: SnapshotCatalog; zh: SnapshotCatalog }

/** Both dictionaries are needed to recognize an unedited field, but only by a weapon or option row. */
export const loadSnapshotLabels = retryableLocaleLoad<SnapshotLabels>((key) =>
  Promise.all([import("@skald/system-dnd5e/data/dnd5e-2024/messages/sheet-snapshot/en.json"), import("@skald/system-dnd5e/data/dnd5e-2024/messages/sheet-snapshot/zh-TW.json")])
    .then(([{ default: en }, { default: zh }]) => key === "en" ? { target: en, other: zh, zh } : { target: zh, other: en, zh }));

/** Only translate fields that still match a default for this exact weapon. No sheet write. */
export function attackText(row: Record<string, unknown>, labels?: SnapshotLabels): AttackText {
  const ref = text(row.ref);
  const target = labels?.target.attacks[ref];
  const other = labels?.other.attacks[ref];
  function field(key: keyof AttackText): string {
    const saved = text(row[key]);
    if (!saved || !target || row.origin === "pack" || row.origin === "custom") return saved;
    // Saved default notes still use the old separator. Match the whole field for this exact weapon.
    const zhNotes = key === "notes" ? labels?.zh.attacks[ref]?.notes : undefined;
    const storedZhNotes = zhNotes?.replaceAll(copyListSeparator("zh-TW"), " · ");
    return other?.[key] === saved || storedZhNotes === saved ? target[key] : saved;
  }
  return { name: field("name"), notes: field("notes"), mastery: field("mastery"), damageType: field("damageType") };
}
