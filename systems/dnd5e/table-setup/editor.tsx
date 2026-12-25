"use client";

import { useState } from "react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@skald/sheet-sdk/components/ui/alert-dialog";
import { DirtyDot } from "@skald/sheet-sdk/components/ui/policy-row";
import { SwitchRow } from "@skald/sheet-sdk/components/ui/switch-row";
import type { TableSetupEditorProps } from "@skald/sheet-sdk/modules/systems";
import { useHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { dndHomebrewStorePort } from "../homebrew/store-port";
import { dndTableHomebrewPort } from "../homebrew/table-share-port";
import { GmHomebrewPicker } from "./gm-homebrew-picker";
import { allowedSources, allowsDevicePacks, allowsGmHomebrew } from "./sources";
import { useGmHomebrewShare } from "./use-gm-homebrew-share";

/**
 * D&D's content sources: the SRD always, players' own packs, and 「GM 的自製內容」 with its share
 * picker. The GM option needs the host's table homebrew port and homebrew store; a host without
 * them (the SDK previewer) does not offer it.
 */
export function SourceEditor({ config, baseline, onChange, disabled, tableId, registerAfterSave, reportPending }: TableSetupEditorProps<string[]>) {
  const t = useTranslations();
  const port = useHostPort(dndTableHomebrewPort);
  const store = useHostPort(dndHomebrewStorePort);
  const offersGm = !!port && !!store;
  const device = allowsDevicePacks(config);
  const gm = offersGm && allowsGmHomebrew(config);
  const share = useGmHomebrewShare({ port: offersGm ? port : null, store: offersGm ? store : null, tableId, ticked: gm, registerAfterSave, reportPending });
  const [confirmUntick, setConfirmUntick] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const savedDevice = baseline === undefined ? device : allowsDevicePacks(baseline);
  const savedGm = baseline === undefined ? gm : offersGm && allowsGmHomebrew(baseline);
  const count = share.view?.closure.ids.length;
  // The picker opens from 「N 項 ›」; a load failure or a failed copy shows without asking.
  const showPicker = gm && (pickerOpen || share.status === "error");

  const list = share.snapshot?.list;
  const untickGm = () => {
    if (list && list.shares.length > 0) setConfirmUntick(true);
    else onChange(allowedSources(device, false));
  };

  return (
    <fieldset className="grid gap-1 text-sm" disabled={disabled}>
      <legend className="text-muted-foreground mb-1 text-xs font-semibold">{t("dndSources.label")}</legend>
      <Source label={t("dndSources.options.srd")} checked locked />
      <Source label={t("dndSources.options.device")} checked={device} disabled={disabled} dirty={device !== savedDevice}
        onChange={(on) => onChange(allowedSources(on, gm))} />
      {offersGm && (
        <>
          <Source label={t("dndSources.options.gm")} hint={t("dndSources.gmHint")} checked={gm} disabled={disabled}
            dirty={gm !== savedGm || (gm && !!share.view?.dirty)}
            onChange={(on) => (on ? onChange(allowedSources(device, true)) : untickGm())} />
          {gm && (
            <button type="button" aria-expanded={showPicker} onClick={() => setPickerOpen(!pickerOpen)}
              className="text-accent flex min-h-11 w-full items-center gap-1 rounded-lg px-3 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              {count === undefined ? t("dndShare.choose") : t("dndShare.picked", { count })}
              <ChevronRight className={showPicker ? "size-4 rotate-90 transition-transform" : "size-4 transition-transform"} aria-hidden="true" />
            </button>
          )}
          {gm && share.copyFailure && (
            <div role="alert" data-slot="copy-failure" className="text-destructive flex items-start gap-2 rounded-lg px-3 py-2 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="grid gap-0.5">
                <span className="font-medium">{t("dndShare.copyFailed", { copied: share.copyFailure.copied, total: share.copyFailure.total })}</span>
                <span className="text-xs">{t("dndShare.copyFailedHint")}</span>
              </span>
            </div>
          )}
          {showPicker && <GmHomebrewPicker share={share} disabled={disabled} />}
          <AlertDialog open={confirmUntick} onOpenChange={setConfirmUntick}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("dndShare.untick.title")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t(list && list.viewerId === list.ownerId ? "dndShare.untick.owner" : "dndShare.untick.assistant")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("dndShare.untick.cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => onChange(allowedSources(device, false))}>{t("dndShare.untick.confirm")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </fieldset>
  );
}

function Source({ label, hint, checked, disabled, locked, dirty, onChange }: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  locked?: boolean;
  /** Differs from the saved setup. */
  dirty?: boolean;
  onChange?: (on: boolean) => void;
}) {
  return (
    <div className="relative" data-dirty={dirty || undefined}>
      <DirtyDot dirty={dirty} />
      <SwitchRow label={label} description={hint} checked={checked} locked={locked} disabled={disabled} onCheckedChange={(on) => onChange?.(on)} />
    </div>
  );
}
