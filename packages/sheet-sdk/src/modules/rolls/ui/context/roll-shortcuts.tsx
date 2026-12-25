// modules/rolls/ui/context/roll-shortcuts.tsx
"use client";

import * as React from "react";
import { useRollShortcutStore, type RollShortcut } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-shortcut-store";

interface RollShortcutScopeValue {
  characterId: string;
}

const RollShortcutScopeContext = React.createContext<RollShortcutScopeValue | null>(null);

/**
 * 標出「這張卡是擲骰者自己的卡」：只有它底下的技能列表會把技能登記給聊天欄的常用技能 chip。
 * 隊友的卡（characterId 傳 null）、桌外的角色卡頁沒有這層，登記就是空操作。
 */
export function RollShortcutScope({
  characterId,
  children,
}: {
  characterId: string | null;
  children: React.ReactNode;
}) {
  const value = React.useMemo(() => (characterId ? { characterId } : null), [characterId]);
  return (
    <RollShortcutScopeContext.Provider value={value}>
      {children}
    </RollShortcutScopeContext.Provider>
  );
}

/** A sheet can skip mounting its shortcut-only actions outside the owner's scope. */
export function useRollShortcutCharacterId() {
  return React.useContext(RollShortcutScopeContext)?.characterId;
}

/**
 * 把這個列表目前擲得出的技能登記給聊天欄；列表變動時更新、卸載時撤掉。
 * 不在 RollShortcutScope 裡什麼都不做。`shortcuts` 傳 null 表示現在擲不出（沒有擲骰環境、
 * 會開對話框的列）。
 */
export function useRollShortcuts(shortcuts: RollShortcut[] | null) {
  const sourceId = React.useId();

  // The store keeps an equal registration. Resolve its actions against the latest committed
  // rows, never a namesake from another card or a different row with the same label.
  const scope = React.useContext(RollShortcutScopeContext);
  const live = React.useRef<{ scope: RollShortcutScopeValue; rows: RollShortcut[] } | null>(null);
  React.useLayoutEffect(() => {
    live.current = scope && shortcuts ? { scope, rows: shortcuts } : null;
    return () => { live.current = null; };
  }, [scope, shortcuts]);

  // Replace a changed list in one step so the chat never sees a gap between registrations.
  React.useEffect(() => {
    const store = useRollShortcutStore.getState();
    if (!scope || !shortcuts) {
      store.removeSource(sourceId);
      return;
    }
    const previous = store.sources[sourceId];
    const priorRows = previous?.characterId === scope.characterId ? previous.shortcuts : undefined;
    store.setSource(sourceId, scope.characterId, shortcuts.map((shortcut, index) => {
      // A sibling edit replaces the array, not the pressed target. Retain the forwarding
      // functions for this source and row, even when a reorder changed its index.
      const { key, label } = shortcut;
      const matches = (row: RollShortcut) => row.key === key && row.label === label;
      const prior = priorRows?.[index] && matches(priorRows[index]) ? priorRows[index] : priorRows?.findLast(matches);
      if (prior && !!prior.adjust === !!shortcut.adjust) {
        return { ...shortcut, roll: prior.roll, adjust: prior.adjust };
      }
      const current = () => live.current?.scope === scope ? live.current.rows.findLast(matches) : undefined;
      return {
        ...shortcut,
        roll: () => current()?.roll(),
        adjust: shortcut.adjust ? () => current()?.adjust?.() : undefined,
      };
    }));
  }, [scope, shortcuts, sourceId]);

  React.useEffect(() => () => useRollShortcutStore.getState().removeSource(sourceId), [sourceId]);
}
