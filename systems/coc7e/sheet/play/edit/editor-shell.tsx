"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { cn } from "@skald/sheet-sdk/lib/utils";

export interface EditorShellProps {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  /** Writes the draft and closes; absent for an editor that writes as you go. */
  onSave?: () => void;
  saveDisabled?: boolean;
  /** The save button's label (default 儲存). */
  saveLabel?: string;
  /** Extra footer actions on the left (移除). */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  reading?: boolean;
  /** Marks the dialog for tests and screenshots. */
  name: string;
}

/** One editor of the play view's edit mode: a dialog with 取消／儲存 (or 完成 when it writes as you go). */
export function EditorShell({ title, description, onClose, onSave, saveDisabled, saveLabel, actions, children, className, reading, name }: EditorShellProps) {
  const t = useTranslations("cocPlay.editor");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        size={reading ? "reading" : "default"}
        className={cn("gap-3 p-4 sm:p-6", !reading && "max-h-[90dvh] overflow-y-auto", className)}
        data-coc-editor={name}
      >
        <DialogHeader className="text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>{description ?? title}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">{actions}</div>
          <div className="ml-auto flex gap-2">
            {onSave ? (
              <>
                <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>{t("cancel")}</Button>
                <Button type="button" className="min-h-11" disabled={saveDisabled} onClick={onSave}>{saveLabel ?? t("save")}</Button>
              </>
            ) : (
              <Button type="button" className="min-h-11" onClick={onClose}>{t("done")}</Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A labelled row of an editor: the label on the left, the control on the right. */
export function EditorRow({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div className="min-w-0">
        <label className="font-medium [word-break:keep-all]" htmlFor={htmlFor}>{label}</label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
