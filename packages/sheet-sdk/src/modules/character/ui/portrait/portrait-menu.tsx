"use client";

import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import Image from "next/image";
import { createTranslator, useLocale, useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { ChoiceCard } from "@skald/sheet-sdk/components/ui/choice-card";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@skald/sheet-sdk/components/ui/dialog";
import { useFocusReturn } from "@skald/sheet-sdk/components/ui/use-focus-return";
import type { PortraitEditorProps } from "@skald/sheet-sdk/modules/systems/ui/core-ports";
import en from "./messages/en.json";
import zh from "./messages/zh-TW.json";

interface PortraitMenuProps extends Omit<PortraitEditorProps, "onCancel"> {
  Editor: ComponentType<PortraitEditorProps>;
  onClose: () => void;
  uploading: boolean;
  onPick: () => void;
  onRemove: () => void;
}

const choice = "min-h-16 flex-col justify-center gap-1 rounded-lg bg-transparent px-4 text-sm sm:min-h-30 sm:px-5";
const action = "h-auto min-h-11 min-w-0 flex-1 shrink rounded-lg bg-transparent whitespace-normal px-1 sm:px-3";

export function PortraitMenu({ Editor, src, name, uploading, onPick, onRemove, onClose, onConfirm }: PortraitMenuProps) {
  const locale = useLocale();
  const t = createTranslator({ locale, messages: locale === "zh-TW" ? zh : en, namespace: "portraitMenu" });
  const chrome = useTranslations("characters.chrome");
  const common = useTranslations("common");
  const focus = useFocusReturn();
  const focusDialog = (event: Event) => {
    focus.remember();
    // Do not focus a portrait action on open.
    if (event.target instanceof HTMLElement) {
      event.preventDefault();
      event.target.focus();
    }
  };
  const [editing, setEditing] = useState(false);
  // A host may finish rendering a file after cancellation, unmount or a second press.
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const finish = (file?: File) => {
    if (!active.current) return;
    active.current = false;
    onClose();
    if (file) onConfirm(file);
  };
  const cancel = () => finish();
  const edit = () => setEditing(true);

  if (editing) return <Editor src={src} name={name} onCancel={cancel} onConfirm={finish} />;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) cancel(); }}>
      {src ? (
        <DialogContent
          size="md"
          className="max-h-[94dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto rounded-2xl p-4 pb-3 sm:p-6 print:hidden"
          onOpenAutoFocus={focusDialog}
          onCloseAutoFocus={focus.restore}
          closeLabel={common("close")}
          data-portrait-dialog
        >
          <DialogHeader className="text-left">
            <DialogTitle className="pr-8 wrap-anywhere">{name}</DialogTitle>
            <DialogDescription className="sr-only">{chrome("portraitDialogTitle")}</DialogDescription>
          </DialogHeader>
          <div className="relative mx-auto aspect-3/4 w-full max-w-[min(18.75rem,48dvh)]">
            <Image src={src} alt={chrome("portraitAlt")} fill unoptimized sizes="300px" className="object-contain" />
          </div>
          <DialogFooter className="flex-row gap-2 sm:mt-5">
            <Button type="button" variant="outline" pending={uploading} className={`${action} grow-[1.3]`} onClick={onPick}>
              {uploading ? chrome("portraitUploading") : chrome("portraitReplace")}
            </Button>
            <Button type="button" variant="outline" disabled={uploading} className={action} onClick={edit}>
              {t("create")}
            </Button>
            <Button type="button" variant="ghost" disabled={uploading} className={action}
              onClick={() => { onRemove(); cancel(); }}>
              {chrome("portraitRemove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : (
        <DialogContent
          phone="full"
          showCloseButton={false}
          className="max-h-[94dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto rounded-2xl px-4 pt-6 pb-[max(0.5rem,env(safe-area-inset-bottom))] max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:gap-6 sm:p-6 print:hidden"
          onOpenAutoFocus={focusDialog}
          onCloseAutoFocus={focus.restore}
          data-portrait-dialog
        >
          <DialogHeader className="text-left">
            <DialogTitle>{t("add")}</DialogTitle>
            <DialogDescription className="wrap-anywhere">{t("empty", { name })}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <ChoiceCard className={choice} aria-label={chrome("portraitUpload")} onClick={() => { cancel(); onPick(); }}>
              <span className="font-medium">{chrome("portraitUpload")}</span>
              <span className="text-xs text-muted-foreground">{t("device")}</span>
            </ChoiceCard>
            <ChoiceCard className={choice} aria-label={t("create")} onClick={edit}>
              <span className="font-medium">{t("create")}</span>
              <span className="text-xs text-muted-foreground sm:hidden">{t("createHint")}</span>
              <span className="hidden text-xs whitespace-pre-line text-muted-foreground sm:block">{t("createHintWide")}</span>
            </ChoiceCard>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="min-h-11 sm:min-w-24" onClick={cancel}>{common("cancel")}</Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
