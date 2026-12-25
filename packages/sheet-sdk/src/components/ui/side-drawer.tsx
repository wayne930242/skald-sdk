"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { useTranslations } from "next-intl";

import { DialogModalScope } from "@skald/sheet-sdk/components/ui/dialog";
import { useFocusReturn } from "@skald/sheet-sdk/components/ui/use-focus-return";
import { cn } from "@skald/sheet-sdk/lib/utils";

interface SideDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Pinned under the scrolling body, e.g. a `SaveBar`. */
  footer?: ReactNode;
  /** Pixels kept free at the top (the top bar): the drawer and its dimming start below it. */
  topOffset?: number;
  /** Drawer width in pixels; never wider than the viewport. */
  width?: number;
  /** Where focus goes after closing when the opener is gone (default: the element focused at open). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
  className?: string;
}

/**
 * Right-hand drawer for desktop: slides in under the top bar and dims what is left of the page.
 * Esc, the dimmed area and the close button all ask the host to close; a confirm dialog may stack
 * on top of it (Radix closes the top layer first).
 */
export function SideDrawer({ open, onOpenChange, title, description, footer, topOffset = 0, width = 560, returnFocusRef, children, className }: SideDrawerProps) {
  const t = useTranslations("common");
  const focusReturn = useFocusReturn(returnFocusRef);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="side-drawer-overlay"
          style={{ top: topOffset }}
          className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-x-0 bottom-0 z-50 bg-black/40 motion-reduce:animate-none"
        />
        <DialogPrimitive.Content
          data-slot="side-drawer"
          style={{ top: topOffset, width }}
          {...(description ? {} : { "aria-describedby": undefined })}
          onOpenAutoFocus={focusReturn.remember}
          onCloseAutoFocus={focusReturn.restore}
          className={cn(
            "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right fixed right-0 bottom-0 z-50 flex max-w-full flex-col border-l shadow-lg duration-300 motion-reduce:animate-none",
            className,
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b py-1 pr-1 pl-4">
            <DialogPrimitive.Title className="truncate text-base font-semibold">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close
              aria-label={t("close")}
              className="text-muted-foreground hover:text-foreground inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <XIcon className="size-5" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          {description ? <DialogPrimitive.Description className="text-muted-foreground px-4 pt-3 text-sm">{description}</DialogPrimitive.Description> : null}
          <div data-slot="side-drawer-body" className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <DialogModalScope>{children}</DialogModalScope>
          </div>
          {footer ? <div className="shrink-0">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
