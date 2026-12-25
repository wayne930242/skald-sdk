"use client";

import { useEffect, useState } from "react";
import { loadIndexRows, type IndexName, type IndexRow } from "../reference/creature-index";

export { crValue, loadIndexRows, type IndexName, type IndexRow } from "../reference/creature-index";

/** `loadIndexRows` as a hook: null until the index has loaded (or while `enabled` is false). */
export function useIndexRows(index: IndexName, locale: string, enabled = true): IndexRow[] | null {
  const [state, setState] = useState<{ key: string; rows: IndexRow[] } | null>(null);
  const key = `${index}:${locale}`;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void loadIndexRows(index, locale).then((rows) => {
      if (live) setState({ key, rows });
    });
    return () => {
      live = false;
    };
  }, [enabled, index, key, locale]);
  return enabled && state?.key === key ? state.rows : null;
}
