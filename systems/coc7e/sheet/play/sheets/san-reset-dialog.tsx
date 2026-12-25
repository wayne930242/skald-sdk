"use client";

import { Suspense, useRef } from "react";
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
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { sanLossScope } from "../../../domain/play/edition-rules";
import { planSanLossReset } from "../../../domain/play/san-reset";
import { restoreSanFlash, takeSanFlash } from "../../../roll-follow-ups/san-flash";
import { useCocPlay } from "../play-context";
import { sanNote } from "../vitals-model";
import { SheetsCatalog } from "./sheets-catalog";
import { toastWithUndo, useSheetNote, useSheetWrites } from "./sheet-writes";

/**
 * The SAN loss counter reset, from the SAN note's menu: after a confirm, the player's own
 * SAN loss counter of this scope starts again (`planSanLossReset`). The toast undoes it.
 */
export default function SanResetDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const writes = useSheetWrites();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <Suspense fallback={null}>
          <SheetsCatalog>
            <Content writes={writes} onClose={() => onOpenChange(false)} />
          </SheetsCatalog>
        </Suspense>
      )}
    </AlertDialog>
  );
}

function Content({ writes, onClose }: { writes: ReturnType<typeof useSheetWrites>; onClose: () => void }) {
  const sheets = useTranslations("cocSheets");
  const { slug, data, model } = useCocPlay();
  const scope = sanLossScope(slug);
  const t = useTranslations(`cocSheets.reset.${scope}`);
  const note = useSheetNote();
  const characterId = useRollOptional()?.characterId;
  const loss = sanNote(slug, data, model.vitals.san.current, model.sanLoss).loss;
  const done = useRef(false);

  const confirm = () => {
    if (done.current) return;
    done.current = true;
    const changes = writes.apply(planSanLossReset(slug, model.sanLoss));
    onClose();
    if (changes.length === 0) return;
    // The SAN tile's 「（−N）」 mark goes with the counter; the undo puts it back
    const flash = takeSanFlash(characterId);
    toastWithUndo(t("done"), sheets("undo"), () => {
      writes.undo(changes);
      if (flash) restoreSanFlash(flash);
      void note(t("chatUndo", { loss }), loss);
    });
    void note(t("chat", { loss }), 0);
  };

  return (
    <AlertDialogContent data-coc-san-reset>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("title")}</AlertDialogTitle>
        <AlertDialogDescription>{t("body", { loss })}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel className="max-md:h-11">{sheets("cancel")}</AlertDialogCancel>
        <AlertDialogAction className="max-md:h-11" disabled={!writes.editable} onClick={confirm}>
          {t("confirm")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
