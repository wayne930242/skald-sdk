"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";

export function FateDialog({ title, description, close, restoreFocus, children }: {
  title: string; description?: string; close: () => void; restoreFocus: () => void; children: ReactNode;
}) {
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent showCloseButton={false} {...(description ? {} : { "aria-describedby": undefined })} onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}
      size="xl" phone="full" className="top-auto bottom-0 max-h-[90dvh] w-full translate-y-0 overflow-y-auto rounded-t-xl rounded-b-none sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-xl">
      <header className="space-y-2">
        <DialogTitle className="font-display text-xl">{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </header>
      {children}
    </DialogContent>
  </Dialog>;
}