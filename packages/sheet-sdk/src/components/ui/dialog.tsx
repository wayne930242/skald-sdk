"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";

import { useDialogCloseLabel } from "@skald/sheet-sdk/components/providers/dialog-close-label-provider";
import { useFocusReturn } from "@skald/sheet-sdk/components/ui/use-focus-return";
import { cn } from "@skald/sheet-sdk/lib/utils";

/**
 * The pane a host lets reading dialogs dock into (a table session's workspace beside the chat).
 * Null, the default, keeps every dialog modal over the whole page.
 */
const DialogDockContext = React.createContext<HTMLElement | null>(null);

/**
 * Lets `size="reading"` dialogs below it fill `container` instead of covering the page: not modal,
 * no backdrop, so whatever sits outside the container (the chat) stays usable while one is open.
 * Pass null where the host has no such pane (a phone layout); those dialogs stay modal.
 */
function DialogDockProvider({ container, children }: { container: HTMLElement | null; children: React.ReactNode }) {
  return <DialogDockContext.Provider value={container}>{children}</DialogDockContext.Provider>;
}

/**
 * True inside a modal surface (a modal dialog, alert dialog, sheet or drawer): a reading dialog
 * opened from one stays modal too, since a docked one would lose focus to the surface's trap.
 */
const ModalSurfaceContext = React.createContext(false);

function DialogModalScope({ modal = true, children }: { modal?: boolean; children: React.ReactNode }) {
  return <ModalSurfaceContext.Provider value={modal}>{children}</ModalSurfaceContext.Provider>;
}

interface DialogState {
  open: boolean;
  modal: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  setTrigger: (node: HTMLButtonElement | null) => void;
  /** Whether the content docks; it then renders under its own Radix root, with this id. */
  docked: boolean;
  setDocked: (docked: boolean) => void;
  dockedContentId: string;
}

/** The root's open state, for a docked content that renders outside the root's own Radix content. */
const DialogStateContext = React.createContext<DialogState | null>(null);

/** Escape key events a docked dialog let pass because focus was outside it (see `isEscapeLeftToPage`). */
const escapesLeftToPage = new WeakSet<Event>();

/**
 * Whether a docked dialog stood aside for this Escape: Radix marks every Escape as handled while
 * a dialog is open, so a handler outside it that skips handled keys checks this as well.
 */
function isEscapeLeftToPage(event: Event): boolean {
  return escapesLeftToPage.has(event);
}

function Dialog({
  modal = true,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : uncontrolledOpen;
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const [docked, setDocked] = React.useState(false);
  const dockedContentId = React.useId();
  const setTrigger = React.useCallback((node: HTMLButtonElement | null) => {
    triggerRef.current = node;
  }, []);
  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (!controlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [controlled, onOpenChange],
  );
  const state = React.useMemo<DialogState>(
    () => ({ open, modal, onOpenChange: handleOpenChange, triggerRef, setTrigger, docked, setDocked, dockedContentId }),
    [open, modal, handleOpenChange, setTrigger, docked, dockedContentId],
  );
  return (
    <DialogStateContext.Provider value={state}>
      <DialogPrimitive.Root data-slot="dialog" modal={modal} open={open} onOpenChange={handleOpenChange} {...props} />
    </DialogStateContext.Provider>
  );
}

function DialogTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  const state = React.useContext(DialogStateContext);
  const setTrigger = state?.setTrigger;
  const setRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      setTrigger?.(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref, setTrigger],
  );
  // Radix points aria-controls at the root's own content, which a docked dialog does not render
  const controls = state?.docked ? { "aria-controls": state.dockedContentId } : {};
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" ref={setRef} {...controls} {...props} />;
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A dialog's width from `sm` up; below it every dialog keeps 1rem from the screen's edges (or none,
 * with `phone="full"`). Widths come only from here, never from a `max-w-*` class on the content
 * (tests/unit/architecture/session-kit.test.ts R15). `reading`: a full phone sheet and a wide
 * desktop canvas for reading and catalog surfaces. `fit`: as wide as the content. `page`: a whole
 * page shown over the current one, 1040px on a desktop. `screen`: the whole viewport, edge to edge
 * (an image lightbox).
 */
export type DialogSize = "sm" | "md" | "default" | "lg" | "xl" | "2xl" | "3xl" | "fit" | "page" | "screen" | "reading";

const DIALOG_WIDTH: Record<Exclude<DialogSize, "reading">, string> = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  default: "sm:max-w-lg",
  lg: "sm:max-w-xl",
  xl: "sm:max-w-2xl",
  "2xl": "sm:max-w-3xl",
  "3xl": "sm:max-w-4xl",
  fit: "w-fit max-w-none sm:max-w-none",
  page: "sm:max-w-none lg:w-[1040px] lg:max-w-[calc(100%-2rem)]",
  screen: "h-dvh w-screen max-w-none sm:max-w-none rounded-none",
};

type DialogContentProps = React.ComponentProps<typeof DialogPrimitive.Content> & {
  size?: DialogSize;
  /** Below `sm`: `inset` keeps 1rem from the screen's edges, `full` spans the screen (a phone sheet). */
  phone?: "inset" | "full";
  showCloseButton?: boolean;
  modal?: boolean;
  /** Overrides the close button's accessible name for this dialog. */
  closeLabel?: string;
};

/** Both surfaces use Radix Dialog. Keep the 16px icon centred in the same corner on touch. */
function SurfaceCloseButton({ label, className, ...props }: React.ComponentProps<typeof DialogPrimitive.Close> & { label: string }) {
  return (
    <DialogPrimitive.Close
      className={cn(
        "ring-offset-background focus:ring-ring absolute top-4 right-4 grid place-items-center touch:target-44 touch:top-0.5 touch:right-0.5 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none",
        className,
      )}
      {...props}
    >
      <XIcon aria-hidden="true" className="pointer-events-none size-4" />
      <span className="sr-only">{label}</span>
    </DialogPrimitive.Close>
  );
}

const DIALOG_CLOSE_CLASS = "data-[state=open]:bg-muted data-[state=open]:text-muted-foreground";

/**
 * A reading dialog docks into the host's pane (see `DialogDockProvider`) unless it was opened
 * from a modal surface; every other dialog is modal over the page.
 */
function DialogContent(props: DialogContentProps) {
  const dock = React.useContext(DialogDockContext);
  const insideModal = React.useContext(ModalSurfaceContext);
  const state = React.useContext(DialogStateContext);
  if (props.size === "reading" && dock && !insideModal && state) {
    return <DockedDialogContent {...props} container={dock} state={state} />;
  }
  return <ModalDialogContent {...props} rootModal={state?.modal ?? true} />;
}

function ModalDialogContent({
  className,
  children,
  size = "default",
  phone = "inset",
  showCloseButton = true,
  modal = true,
  closeLabel,
  rootModal,
  ...props
}: DialogContentProps & { rootModal: boolean }) {
  const defaultCloseLabel = useDialogCloseLabel();
  return (
    <DialogPortal data-slot="dialog-portal">
      {modal && <DialogOverlay />}
      <DialogPrimitive.Content
        data-slot="dialog-content"
        data-size={size}
        className={cn(
          "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid w-full translate-x-[-50%] translate-y-[-50%] gap-4 border p-6 shadow-lg duration-200 outline-none",
          size === "reading"
            ? "h-dvh max-w-full grid-cols-[minmax(0,1fr)] content-start overflow-y-auto overscroll-contain rounded-none sm:h-auto sm:max-h-[90dvh] sm:max-w-[min(1200px,94vw)] sm:rounded-lg"
            : cn("rounded-lg", phone === "full" ? "max-w-none" : "max-w-[calc(100%-2rem)]", DIALOG_WIDTH[size]),
          className,
        )}
        {...props}
      >
        <DialogModalScope modal={rootModal}>{children}</DialogModalScope>
        {showCloseButton && (
          <SurfaceCloseButton data-slot="dialog-close" className={DIALOG_CLOSE_CLASS} label={closeLabel ?? defaultCloseLabel} />
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

/**
 * The reading dialog filling the host's pane. Not modal: no backdrop, no focus trap, and pointer
 * or focus outside it does not close it, so the rest of the page keeps working. It still takes
 * focus on open and gives it back on close (to its trigger, else the element focused at open,
 * unless the user moved focus elsewhere), and Escape closes it while focus is inside it. The
 * pane stacks several: the newest covers the older ones until it closes.
 */
/** How long after opening a docked dialog takes back focus pulled away without the user. */
const OPENING_FOCUS_HOLD_MS = 1000;

/**
 * A docked dialog has no focus trap, so whatever opened it can pull focus back out: a menu hands
 * focus to its own trigger as it closes, after the dialog took it. Until the user presses a key or
 * a pointer, or the hold runs out, focus that lands outside the dialog goes back in; layers opened
 * on top of it (popovers, nested dialogs) keep theirs. Returns the function that ends the hold.
 */
function holdFocusWhileOpening(content: HTMLElement): () => void {
  const doc = content.ownerDocument;
  let inside: HTMLElement | null = null;
  const onFocusIn = (event: FocusEvent) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;
    if (content.contains(target)) {
      inside = target;
      return;
    }
    if (!content.isConnected) return stop();
    if (target.closest("[role='dialog'], [role='alertdialog'], [data-radix-popper-content-wrapper]")) return;
    (inside?.isConnected ? inside : content).focus({ preventScroll: true });
  };
  const timer = window.setTimeout(() => stop(), OPENING_FOCUS_HOLD_MS);
  function stop() {
    window.clearTimeout(timer);
    doc.removeEventListener("focusin", onFocusIn, true);
    doc.removeEventListener("pointerdown", stop, true);
    doc.removeEventListener("keydown", stop, true);
  }
  doc.addEventListener("focusin", onFocusIn, true);
  doc.addEventListener("pointerdown", stop, true);
  doc.addEventListener("keydown", stop, true);
  return stop;
}

function DockedDialogContent({
  className,
  children,
  size: _size,
  phone: _phone,
  showCloseButton = true,
  modal: _modal,
  closeLabel,
  container,
  state,
  ref,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onEscapeKeyDown,
  onInteractOutside,
  ...props
}: DialogContentProps & { container: HTMLElement; state: DialogState }) {
  const defaultCloseLabel = useDialogCloseLabel();
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const focusReturn = useFocusReturn(state.triggerRef);
  const releaseFocusRef = React.useRef<(() => void) | null>(null);
  const { setDocked } = state;
  // The trigger's aria-controls names this content while it docks (see DialogTrigger)
  React.useLayoutEffect(() => {
    setDocked(true);
    return () => setDocked(false);
  }, [setDocked]);
  React.useEffect(() => () => releaseFocusRef.current?.(), []);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  return (
    <DialogPrimitive.Root open={state.open} onOpenChange={state.onOpenChange} modal={false}>
      <DialogPrimitive.Portal container={container}>
        <DialogPrimitive.Content
          ref={setRef}
          data-slot="dialog-content"
          data-size="reading"
          data-docked=""
          className={cn(
            "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 pointer-events-auto absolute inset-0 grid h-full w-full grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto overscroll-contain p-6 duration-200 outline-none",
            className,
          )}
          id={state.dockedContentId}
          onOpenAutoFocus={(event) => {
            focusReturn.remember();
            releaseFocusRef.current?.();
            if (contentRef.current) releaseFocusRef.current = holdFocusWhileOpening(contentRef.current);
            onOpenAutoFocus?.(event);
          }}
          onCloseAutoFocus={(event) => {
            releaseFocusRef.current?.();
            releaseFocusRef.current = null;
            onCloseAutoFocus?.(event);
            if (!event.defaultPrevented) focusReturn.restore(event);
          }}
          onEscapeKeyDown={(event) => {
            onEscapeKeyDown?.(event);
            if (event.defaultPrevented) return;
            const active = document.activeElement;
            const content = contentRef.current;
            if (content && active && active !== document.body && !content.contains(active)) {
              event.preventDefault();
              escapesLeftToPage.add(event);
            }
          }}
          onInteractOutside={(event) => {
            onInteractOutside?.(event);
            event.preventDefault();
          }}
          {...props}
        >
          {children}
          {showCloseButton && (
            <SurfaceCloseButton data-slot="dialog-close" className={DIALOG_CLOSE_CLASS} label={closeLabel ?? defaultCloseLabel} />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogDockProvider,
  DialogModalScope,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  SurfaceCloseButton,
  isEscapeLeftToPage,
};
