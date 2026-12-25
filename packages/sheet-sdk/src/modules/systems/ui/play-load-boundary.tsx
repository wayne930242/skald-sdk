"use client";

import { Suspense, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { LoadBoundary } from "./load-boundary";
import { renewFailedLoads } from "./retryable-lazy";

export interface PlayLoadBoundaryProps {
  /** Names the error's data attribute: `data-<marker>-play-error`. */
  marker: string;
  /** Shown while the view's labels or chunks load; nothing by default. */
  fallback?: ReactNode;
  /** The part is a dialog: the error shows in a dialog of its own, which this closes. */
  onClose?: () => void;
  /** Stays under the error: the plain view of a part whose lazy form failed. */
  kept?: ReactNode;
  children: ReactNode;
}

/**
 * A failed load of a play view's labels or a part's chunk stays inside that part: an inline retry,
 * which loads it and mounts it and every other failed part again (`LoadBoundary`). Its strings are
 * the app catalog's, since the play catalog may be what failed. With `onClose`, mount it only while
 * the dialog is open: closing has to unmount it, or its error stays.
 */
export function PlayLoadBoundary({ marker, fallback = null, onClose, kept, children }: PlayLoadBoundaryProps) {
  const error = <PlayLoadError marker={marker} dialog={!!onClose} />;
  return (
    <LoadBoundary
      error={onClose
        ? <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent aria-describedby={undefined}>{error}</DialogContent></Dialog>
        : <>{error}{kept}</>}
    >
      <Suspense fallback={fallback}>{children}</Suspense>
    </LoadBoundary>
  );
}

function PlayLoadError({ marker, dialog }: { marker: string; dialog: boolean }) {
  const t = useTranslations("sheetUi");
  return (
    <div
      role="alert"
      className="shell-wrap flex flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground"
      {...{ [`data-${marker}-play-error`]: true }}
    >
      {dialog ? <DialogTitle className="text-sm font-normal">{t("pluginLoadFailed")}</DialogTitle> : <p>{t("pluginLoadFailed")}</p>}
      <Button type="button" variant="outline" size="sm" onClick={renewFailedLoads}>
        {t("pluginLoadRetry")}
      </Button>
    </div>
  );
}
