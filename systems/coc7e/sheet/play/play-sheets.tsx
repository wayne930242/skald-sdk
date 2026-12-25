"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useCocInteraction } from "./interaction";
import { hostEditionParts } from "./host-edition";
import { useCocPlay } from "./play-context";
import { loadSheetsCatalog } from "./sheets/sheets-labels";
import { retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

/** The play view's rules sheets: HP, improvement and the SAN counter reset. */
export type CocSheetKind = "hp" | "improvement" | "sanReset" | "sanRecord" | "development";

interface CocSheets {
  open: (kind: CocSheetKind) => void;
  /** Loads a sheet's chunk ahead (a hover), so the tap opens it at once. */
  preload: (kind: CocSheetKind) => void;
}

const loaders: Record<CocSheetKind, () => Promise<unknown>> = {
  hp: () => import("./sheets/hp-sheet"),
  improvement: () => import("./sheets/improvement-sheet"),
  sanReset: () => import("./sheets/san-reset-dialog"),
  sanRecord: () => import("./sheets/san-record-dialog"),
  development: () => hostEditionParts?.development.load() ?? Promise.resolve(),
};

// Each sheet is its own chunk: none loads with the play view, only on the first open (or a hover).
const HpSheet = retryableLazy(() => import("./sheets/hp-sheet"));
const ImprovementSheet = retryableLazy(() => import("./sheets/improvement-sheet"));
const SanResetDialog = retryableLazy(() => import("./sheets/san-reset-dialog"));
const SanRecordDialog = retryableLazy(() => import("./sheets/san-record-dialog"));
const SHEETS = { sanRecord: SanRecordDialog, hp: HpSheet, improvement: ImprovementSheet, sanReset: SanResetDialog, development: hostEditionParts?.development.Sheet } as const;

const DyingNoticeBody = retryableLazy(() => import("./sheets/dying-notice"));

/** The dying notice under the vitals, loaded only while the card is dying, in play. */
export function DyingNotice() {
  const { model } = useCocPlay();
  const editing = useCocInteraction().mode === "edit";
  if (editing || !model.flags.includes("dying")) return null;
  return (
    <PlayLoadBoundary marker="coc" fallback={null}>
      <DyingNoticeBody />
    </PlayLoadBoundary>
  );
}

const NO_SHEETS: CocSheets = { open: () => {}, preload: () => {} };
const CocSheetsContext = createContext<CocSheets>(NO_SHEETS);

/** Opens a rules sheet; outside the host (a test without one) it does nothing. */
export function useCocSheets(): CocSheets {
  return useContext(CocSheetsContext);
}

/**
 * Holds the open rules sheet. A sheet stays mounted once loaded, so its applied change keeps its
 * undo after it closes. Closing gives focus back to what opened it: the sheet opens from a value or
 * a menu, not a dialog trigger, so Radix has nothing to return it to.
 */
export function CocSheetsHost({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<CocSheetKind | null>(null);
  const [loaded, setLoaded] = useState<readonly CocSheetKind[]>([]);
  const opener = useRef<HTMLElement | null>(null);
  const refocus = useRef(false);
  const locale = useLocale();
  // A sheet's code and its labels load together: the first tap waits once, not twice
  const preload = useCallback((kind: CocSheetKind) => {
    loadSheetsCatalog.retry(locale);
    void Promise.all([loaders[kind](), loadSheetsCatalog(locale)]).catch(() => {});
  }, [locale]);
  const openSheet = useCallback((kind: CocSheetKind) => {
    preload(kind);
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLoaded((previous) => (previous.includes(kind) ? previous : [...previous, kind]));
    setOpen(kind);
  }, [preload]);
  const value = useMemo(() => ({ open: openSheet, preload }), [openSheet, preload]);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    if (opener.current?.isConnected) opener.current.focus();
  }, [open]);
  const onOpenChange = (kind: CocSheetKind) => (next: boolean) => {
    if (next) return setOpen(kind);
    refocus.current = true;
    setOpen((current) => (current === kind ? null : current));
  };
  // A sheet that failed to load leaves the page with its dialog, so the next open mounts it again.
  const forget = (kind: CocSheetKind) => {
    onOpenChange(kind)(false);
    setLoaded((kinds) => kinds.filter((entry) => entry !== kind));
  };
  return (
    <CocSheetsContext.Provider value={value}>
      {children}
      {loaded.map((kind) => {
        const Sheet = SHEETS[kind];
        return Sheet && (
          <PlayLoadBoundary key={kind} marker="coc" onClose={() => forget(kind)}>
            <Sheet open={open === kind} onOpenChange={onOpenChange(kind)} />
          </PlayLoadBoundary>
        );
      })}
    </CocSheetsContext.Provider>
  );
}
