// modules/rolls/ui/stores/roll-shortcut-store.ts
//
// 角色卡上「現在擲得出的技能」：技能列表（coc-skill-list、stat-list 的列）把自己登記進來，
// 聊天欄的常用技能 chip 從這裡取得數值與擲骰函式。
//
// 為什麼是 store：聊天欄與角色卡宿主（RollProvider 所在）是 page-client 底下的兩棵子樹，
// 沒有共同的 React 祖先能放 context。chip 一按就呼叫該列自己的擲骰函式——也就是卡上
// 點那個技能走的同一條路（RollProvider.executeRoll，帶擲骰對象、下一擲、成長勾），
// 這裡不另外擲骰。
//
// 只有擁有者自己的卡會登記（見 RollShortcutScope），所以隊友的卡不會出現在 chip 裡。
import { create } from "zustand";
import type { SkillRollActions } from "../../domain/skill-chip";

export interface RollShortcut extends SkillRollActions {
  /** 技能的顯示名稱（目前語言）；也是 chip 上的字，沒有 key 的舊歷史紀錄靠它比對 */
  label: string;
  /**
   * 技能或列的固定識別碼，對應檢定的 rollKey 或技能總值的 skillKey。
   * 換語言或翻譯組後，技能名稱可能改變，仍用這個識別碼比對紀錄。
   */
  key?: string;
  /** Only a shortcut for a skill rolled as a total can replay a simple roll's skillKey. */
  acceptsSkillTotal?: boolean;
  /** A system can recognize a removed sibling key and veto the legacy name fallback. */
  acceptsFallbackKey?: (unmatchedKey: string) => boolean;
  /** 卡上目前的目標值；沒有就不顯示 */
  value?: number;
  /**
   * 這一列是角色的屬性檢定時，在手機角色抽屜露出列的屬性格上的短名（PLAN D9：感知檢定 → 感知）。
   * 系統的角色卡自己標；沒有標的系統，露出列只放常用技能。
   */
  peekLabel?: string;
}

interface RollShortcutSource {
  characterId: string;
  shortcuts: RollShortcut[];
}

interface RollShortcutState {
  /** 每個登記來源（一個技能列表或一列）目前擲得出的技能 */
  sources: Record<string, RollShortcutSource>;
  setSource: (id: string, characterId: string, shortcuts: RollShortcut[]) => void;
  removeSource: (id: string) => void;
  reset: () => void;
}

/**
 * Compare the availability of options, not callback identities. useRollShortcuts forwards
 * both actions to the current row, even when an unrelated sheet edit leaves the chips unchanged.
 */
function sameShortcuts(
  current: RollShortcutSource,
  characterId: string,
  next: RollShortcut[],
): boolean {
  return (
    current.characterId === characterId &&
    current.shortcuts.length === next.length &&
    current.shortcuts.every((item, index) => {
      return (
        item.label === next[index].label &&
        item.key === next[index].key &&
        item.acceptsSkillTotal === next[index].acceptsSkillTotal &&
        item.acceptsFallbackKey === next[index].acceptsFallbackKey &&
        item.value === next[index].value &&
        item.peekLabel === next[index].peekLabel &&
        !!item.adjust === !!next[index].adjust
      );
    })
  );
}

export const useRollShortcutStore = create<RollShortcutState>((set) => ({
  sources: {},
  setSource: (id, characterId, shortcuts) =>
    set((state) => {
      // 卡上改一個無關的欄位，列表會重算出內容相同的新陣列；不換掉就不會通知聊天欄重畫
      const current = state.sources[id];
      if (current && sameShortcuts(current, characterId, shortcuts)) return state;
      return { sources: { ...state.sources, [id]: { characterId, shortcuts } } };
    }),
  removeSource: (id) =>
    set((state) => {
      if (!(id in state.sources)) return state;
      const { [id]: _removed, ...rest } = state.sources;
      return { sources: rest };
    }),
  reset: () => set({ sources: {} }),
}));

/** 某個角色目前所有來源合併後的技能，名稱相同時後登記的優先 */
export function shortcutsForCharacter(
  sources: Record<string, RollShortcutSource>,
  characterId: string | undefined,
): Map<string, RollShortcut> {
  return shortcutIndexForCharacter(sources, characterId).byName;
}

/** Last registration wins independently for each stable key and each legacy display name. */
export function shortcutIndexForCharacter(
  sources: Record<string, RollShortcutSource>,
  characterId: string | undefined,
) {
  const byName = new Map<string, RollShortcut>();
  const byKey = new Map<string, RollShortcut>();
  if (characterId) {
    for (const source of Object.values(sources)) {
      if (source.characterId !== characterId) continue;
      for (const shortcut of source.shortcuts) {
        byName.set(shortcut.label, shortcut);
        if (shortcut.key !== undefined) byKey.set(shortcut.key, shortcut);
      }
    }
  }
  return { byName, byKey };
}
