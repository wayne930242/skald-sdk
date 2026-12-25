"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { TableSetupAfterSaveResult, TableSetupEditorProps } from "@skald/sheet-sdk/modules/systems";
import type { HomebrewItemRecord, HomebrewPackRecord } from "../homebrew/domain/types";
import type { DndHomebrewStore, HomebrewOwner } from "../homebrew/store-port";
import type { DndTableHomebrew, TableShareErrorCode } from "../homebrew/table-share-port";
import {
  baselineOf,
  draftFromShare,
  ownShare,
  shareAction,
  viewShare,
  type ShareDraft,
  type ShareSnapshot,
  type ShareView,
} from "./gm-homebrew-model";
import { loadShareSnapshot } from "./gm-homebrew-step";

/** What the picker reads: the last load, the viewer's draft over it, and how the draft stands. */
export interface GmHomebrewShare {
  status: "loading" | "ready" | "error";
  /** Who is signed in: only an account lists its own rows and shares them. */
  account: HomebrewOwner;
  packs: readonly HomebrewPackRecord[];
  snapshot: ShareSnapshot | null;
  draft: ShareDraft;
  view: ShareView | null;
  /** A removal of someone's share is running. */
  busy: boolean;
  /** The last save's copy to the table failed: how many of the entries it sent the table holds. */
  copyFailure: CopyFailure | null;
  toggle(id: string): void;
  setRefresh(on: boolean): void;
  setRemoveDeleted(on: boolean): void;
  /** The owner removes another sharer's share at once (after the picker's confirm). */
  removeOther(sharedBy: string): Promise<TableSetupAfterSaveResult>;
  reload(): void;
}

export interface CopyFailure {
  /** Entries the save sent that the table's share holds after the failure. */
  copied: number;
  /** Entries the save sent. */
  total: number;
}

/** How many of `ids` the viewer's share on the table holds. */
export function copiedOf(snapshot: ShareSnapshot, ids: readonly string[]): number {
  const held = new Set((ownShare(snapshot.list)?.items ?? []).map((item) => item.sourceItemId));
  return ids.filter((id) => held.has(id)).length;
}

interface Loaded {
  account: HomebrewOwner;
  packs: HomebrewPackRecord[];
  snapshot: ShareSnapshot;
  baseline: ReadonlySet<string>;
}

const EMPTY_DRAFT: ShareDraft = { picked: [], refresh: false, removeDeleted: false };

class LoadError extends Error {}

/**
 * The viewer's share of a table's 「GM 的自製內容」 (ADR 0018, homebrew step 8), behind the table
 * port and the homebrew store: loaded once the source is ticked, and an after-save hook that sends
 * the share when it changed, or removes it when the source was unticked. A failed share keeps the
 * draft; a conflict reloads the table's shares and keeps the ticks.
 */
export function useGmHomebrewShare({ port, store, tableId, ticked, registerAfterSave, reportPending }: {
  port: DndTableHomebrew | null;
  store: DndHomebrewStore | null;
  tableId: string;
  ticked: boolean;
  registerAfterSave: TableSetupEditorProps<unknown>["registerAfterSave"];
  reportPending?: TableSetupEditorProps<unknown>["reportPending"];
}): GmHomebrewShare {
  const t = useTranslations("dndShare");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [status, setStatus] = useState<GmHomebrewShare["status"]>("loading");
  const [draft, setDraft] = useState<ShareDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [copyFailure, setCopyFailure] = useState<CopyFailure | null>(null);
  const loads = useRef(0);
  const wanted = !!port && !!store && ticked;
  const started = useRef(false);

  /** Reads the table's shares again; the snapshot read, or null when it failed or a later read won. */
  const load = useCallback(async (keepDraft: boolean): Promise<ShareSnapshot | null> => {
    if (!port || !store) return null;
    const run = ++loads.current;
    try {
      const read = await loadShareSnapshot(store, port, tableId);
      if (!read.ok) throw new LoadError(read.error);
      if (run !== loads.current) return null;
      const { account, packs, snapshot } = read.value;
      setLoaded({ account, packs, snapshot, baseline: baselineOf(snapshot) });
      const live = new Set(snapshot.rows.map((row) => row.id));
      setDraft((current) => (keepDraft ? { ...current, picked: current.picked.filter((id) => live.has(id)) } : draftFromShare(snapshot)));
      setStatus("ready");
      return snapshot;
    } catch {
      if (run === loads.current) setStatus("error");
      return null;
    }
  }, [port, store, tableId]);

  useEffect(() => {
    if (!wanted || started.current) return;
    started.current = true;
    void load(false);
  }, [wanted, load]);

  const view = loaded ? viewShare(loaded.snapshot, draft, loaded.baseline) : null;
  // Picks that differ from the table's share wait for the setup's save (its after-save hook).
  // Reported again on every edit of the picks, so a pick after a failed share counts once more.
  const pending = ticked && !!view?.dirty;
  useEffect(() => {
    reportPending?.(pending ? 1 : 0);
  }, [reportPending, pending, draft]);

  // The after-save hook reads the state as it stands when the setup has saved.
  const latest = useRef({ loaded, draft, ticked });
  useEffect(() => {
    latest.current = { loaded, draft, ticked };
  });
  const message = useCallback((code: TableShareErrorCode) => t(`errors.${code}`), [t]);
  const zh = useLocale() === "zh-TW";
  // An entry's name as the picker shows it; null when the id is none of the viewer's rows.
  const nameOf = useCallback((rows: readonly HomebrewItemRecord[], id: string | undefined): string | null => {
    const row = id ? rows.find((r) => r.id === id) : undefined;
    return row ? (zh ? row.payload.zhTW?.name : undefined) || row.payload.entry?.name || row.key : null;
  }, [zh]);

  useEffect(() => {
    if (!port || !store) return;
    return registerAfterSave(async ({ tableId: savedTable }): Promise<TableSetupAfterSaveResult> => {
      const { loaded: current, draft: currentDraft, ticked: on } = latest.current;
      if (!current) return { ok: true };
      const action = shareAction(current.snapshot, currentDraft, current.baseline, on);
      // A copy that did not go through: the row says how many of the sent entries the table holds.
      const failCopy = (snapshot: ShareSnapshot, ids: readonly string[]) => setCopyFailure({ copied: copiedOf(snapshot, ids), total: ids.length });
      if (action.kind === "none" || action.kind === "remove") setCopyFailure(null);
      switch (action.kind) {
        case "none":
          return { ok: true };
        case "blocked":
          failCopy(current.snapshot, viewShare(current.snapshot, currentDraft, current.baseline).closure.ids);
          return { ok: false, message: message(action.over === "items" ? "limitItems" : "limitBytes") };
        case "duplicate": {
          const rows = current.snapshot.rows;
          failCopy(current.snapshot, viewShare(current.snapshot, currentDraft, current.baseline).closure.ids);
          return { ok: false, message: t("errors.duplicate", { first: nameOf(rows, action.first) ?? "", second: nameOf(rows, action.second) ?? "" }) };
        }
        case "remove": {
          let failed: TableShareErrorCode | null = null;
          for (const sharer of action.sharers) {
            const removed = await port.removeShare(savedTable, sharer);
            if (!removed.ok) failed ??= removed.error;
          }
          await load(false);
          return failed ? { ok: false, message: message(failed) } : { ok: true };
        }
        case "share": {
          const shared = await port.share(savedTable, action.ids, action.expectedRevision);
          if (shared.ok) {
            setCopyFailure(null);
            await load(false);
            return { ok: true };
          }
          // Read the table again, keeping the ticks: what it holds now is what the row reports.
          failCopy((await load(true)) ?? current.snapshot, action.ids);
          const refused = shared.error === "invalid" ? nameOf(current.snapshot.rows, shared.detail) : null;
          return { ok: false, message: refused ? t("errors.invalidEntry", { name: refused }) : message(shared.error) };
        }
      }
    });
  }, [port, store, registerAfterSave, load, message, nameOf, t]);

  const removeOther = useCallback(async (sharedBy: string): Promise<TableSetupAfterSaveResult> => {
    if (!port) return { ok: true };
    setBusy(true);
    const removed = await port.removeShare(tableId, sharedBy);
    await load(true);
    setBusy(false);
    return removed.ok ? { ok: true } : { ok: false, message: message(removed.error) };
  }, [port, tableId, load, message]);

  return {
    status: loaded && status === "loading" ? "ready" : status,
    account: loaded?.account ?? "account",
    packs: loaded?.packs ?? [],
    snapshot: loaded?.snapshot ?? null,
    draft,
    view,
    busy,
    copyFailure,
    toggle: (id) => setDraft((d) => ({ ...d, picked: d.picked.includes(id) ? d.picked.filter((x) => x !== id) : [...d.picked, id] })),
    setRefresh: (on) => setDraft((d) => ({ ...d, refresh: on })),
    setRemoveDeleted: (on) => setDraft((d) => ({ ...d, removeDeleted: on })),
    removeOther,
    reload: () => {
      setStatus("loading");
      void load(true);
    },
  };
}
