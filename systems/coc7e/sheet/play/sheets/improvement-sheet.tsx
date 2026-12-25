"use client";

import { Suspense, useRef } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { applyImprovement } from "../../../domain/play/improvement";
import { COC_PLAY_PATHS as paths } from "../../../domain/play/paths";
import { useCocPlay } from "../play-context";
import { ResultRow, spendImprovementRolls, useImprovementChatList, useImprovementResults } from "./improvement-rolls";
import { SheetsCatalog } from "./sheets-catalog";
import { toastWithUndo, useSheetNote, useSheetWrites } from "./sheet-writes";

/**
 * The improvement sheet, from the desktop vitals bar or the sheet's menu: every skill
 * ticked for improvement rolls 1D100 (`rollImprovement`: above the skill or 96+ succeeds, +1D10;
 * reaching 90 awards 2D6 SAN). 套用 writes the shown results once,
 * clears the ticks and posts a chat line; the toast undoes it.
 */
export default function ImprovementSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const writes = useSheetWrites();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <Suspense fallback={null}>
          <SheetsCatalog>
            <Content writes={writes} onClose={() => onOpenChange(false)} />
          </SheetsCatalog>
        </Suspense>
      )}
    </Dialog>
  );
}

function Content({ writes, onClose }: { writes: ReturnType<typeof useSheetWrites>; onClose: () => void }) {
  const t = useTranslations("cocSheets.improvement");
  const sheets = useTranslations("cocSheets");
  const { model, data } = useCocPlay();
  const note = useSheetNote();
  const applied = useRef(false);
  const { results, names, key } = useImprovementResults();
  const chatList = useImprovementChatList();
  const improved = results.filter((result) => result.success);
  const san = model.vitals.san;

  const apply = () => {
    if (!writes.editable || applied.current || results.length === 0) return;
    applied.current = true;
    let next;
    try {
      // A write that landed after this render (a tick after its dice animation) would be overwritten
      if (JSON.stringify(writes.current()[paths.skills] ?? null) !== JSON.stringify(data[paths.skills] ?? null)) throw new Error("stale");
      next = applyImprovement(model.skillItems, results, { current: san.current, max: san.max });
    } catch {
      toast.error(t("stale"));
      onClose();
      return;
    }
    const award = results.reduce((sum, result) => sum + result.sanAward, 0);
    const changes = writes.apply({ ...next, [paths.skills]: toPlainJson(next[paths.skills]) });
    onClose();
    if (changes.length === 0) return;
    const restore = spendImprovementRolls(key);
    const list = chatList(results, names);
    const summary = improved.length > 0 ? t("toast.applied", { count: improved.length }) : t("toast.cleared", { count: results.length });
    toastWithUndo(summary, sheets("undo"), () => {
      writes.undo(changes);
      // The undone rolls stand: reopening shows them again, not fresh dice
      restore();
      void note(t("chat.undo"), improved.length);
    });
    const line = t("chat.applied", { list: list.join(t("separator")) });
    void note(award > 0 ? `${line}${t("separator")}${t("chat.san", { amount: award })}` : line, improved.length);
  };

  return (
    <DialogContent
      showCloseButton={false}
      phone="full" className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none"
      data-coc-improvement-sheet
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={t("close")}>
            <X className="size-5" />
          </Button>
        </DialogClose>
        <DialogTitle className="flex-1 text-xl">{t("title")}</DialogTitle>
        <span className="text-sm text-muted-foreground tabular-nums">{t("count", { count: results.length })}</span>
      </header>
      <DialogDescription className="sr-only">{t("rule")}</DialogDescription>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <p className="text-sm text-muted-foreground">{t("rule")}</p>
        {results.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground" data-coc-improvement-empty>{t("empty")}</p>
        ) : (
          <ul className="divide-y divide-border" aria-label={t("listLabel")}>
            {results.map((result) => (
              <ResultRow key={result.id} result={result} name={names.get(result.id) ?? result.id} />
            ))}
          </ul>
        )}
      </div>
      <footer data-mini-clear="" className="space-y-3 border-t border-border px-4 py-4">
        {results.length > 0 && (
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">{t("summary", { improved: improved.length, marked: results.length })}</p>
            <p className="text-xs text-muted-foreground">{t("sanNote")}</p>
          </div>
        )}
        {!writes.editable && <p className="text-xs text-muted-foreground">{t("readOnly")}</p>}
        {results.length > 0 && (
          <Button type="button" className="min-h-12 w-full rounded-full text-base" disabled={!writes.editable} onClick={apply} data-coc-improvement-apply>
            {improved.length > 0 ? t("apply", { count: improved.length }) : t("applyNone", { count: results.length })}
          </Button>
        )}
        <DialogClose asChild>
          <Button type="button" variant="outline" className="min-h-12 w-full rounded-full text-base">
            {results.length > 0 ? t("cancel") : t("close")}
          </Button>
        </DialogClose>
      </footer>
    </DialogContent>
  );
}
