"use client";

import { Suspense, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import { ImagePlus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@skald/sheet-sdk/components/ui/dialog";
import { LoadFailureBoundary } from "@skald/sheet-sdk/modules/rolls/ui/dice/load-failure-boundary";
import { useHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { corePorts, type PortraitUploadPort } from "@skald/sheet-sdk/modules/systems/ui/core-ports";
import { retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

const PortraitMenu = retryableLazy(() => import("./portrait-menu").then(({ PortraitMenu }) => ({ default: PortraitMenu })));
const noSubscription = () => () => {};
const signedOut = () => false;

/** Whether the host's portrait upload can store a file now: it has one and someone is signed in. */
export function usePortraitUpload(): PortraitUploadPort | null {
  const port = useHostPort(corePorts.portraitUpload);
  const signedIn = useSyncExternalStore(port?.subscribe ?? noSubscription, port?.isSignedIn ?? signedOut, signedOut);
  return signedIn ? port : null;
}

export interface PortraitActionsInput {
  /** The portrait URL, or null when the character has none. */
  src: string | null;
  /** The character's name for the dialog and the trigger's label; empty when unnamed. */
  name: string;
  /** The character id the upload is stored under; null when there is nothing to store it on. */
  characterId: string | null;
  /** Whether the viewer may change the character (owner or editor, not a read-only link). */
  editable: boolean;
  /** Writes the new portrait URL ("" removes it). Absent when the viewer cannot write. */
  onChange: ((url: string) => void) | null;
}

/** A new identity has no persistent id yet. The form owns the preview and commits the file. */
interface HeldPortraitInput extends Pick<PortraitActionsInput, "src" | "name" | "editable"> {
  hold(file: File | null): void;
}

export interface PortraitActions {
  /** Whether tapping the portrait does anything: view it, or upload a first one. */
  interactive: boolean;
  /** Whether this viewer can upload, replace or remove. */
  canUpload: boolean;
  blocked?: boolean;
  uploading: boolean;
  /** The tap: views a portrait large (with replace/remove for editors), or picks a first one. */
  activate: () => void;
  /** An empty state's upload button: choose a source if available, otherwise pick a file. */
  pick: () => void;
  /** Accessible name of the tap target. */
  label: string;
  /** The hidden file input and the dialog; render once next to the trigger. */
  elements: ReactNode;
}

/**
 * Viewing and changing a character's portrait from outside its form: the sheet header avatar and
 * a play view. Anyone can view the portrait large; an editor who is signed in can also upload,
 * replace or remove it, through the host's portrait upload (the image field's too). Read-only
 * viewers, and every viewer of a host without uploads, only view it.
 */
export function usePortraitActions(input: PortraitActionsInput | HeldPortraitInput): PortraitActions {
  const { src, name, editable } = input;
  const hold = "hold" in input ? input.hold : null;
  const characterId = "characterId" in input ? input.characterId : null;
  const onChange = "onChange" in input ? input.onChange : null;
  const remove = () => hold ? hold(null) : onChange?.("");
  const t = useTranslations("characters.chrome");
  const uploader = usePortraitUpload();
  const inputRef = useRef<HTMLInputElement>(null);
  const [menuFailed, setMenuFailed] = useState(false);
  const canUpload = editable && (!!hold || (!!onChange && !!characterId)) && !!uploader;
  const Editor = canUpload && !menuFailed ? uploader.Editor : undefined;
  const shownName = name || t("portraitUnnamed");

  // Each visit has its own identity, even when switching away and back to the same character.
  const target = useMemo(() => ({ characterId, src, canUpload, Editor }), [characterId, src, canUpload, Editor]);
  const [open, setOpen] = useState<"view" | typeof target | null>(null);
  const [uploadingFor, setUploadingFor] = useState<typeof target | null>(null);
  const uploading = uploadingFor === target;
  const pending = useRef<typeof target | null>(null);
  useLayoutEffect(() => () => { pending.current = null; }, [target]);

  const pickFile = () => {
    if (canUpload && !pending.current) inputRef.current?.click();
  };
  const activate = () => {
    if (pending.current) return;
    if (Editor) setOpen(target);
    else if (src) setOpen("view");
    else pickFile();
  };
  const pick = src ? pickFile : activate;

  const handleFile = async (file: File) => {
    if (!canUpload || !uploader?.isSignedIn() || pending.current) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("portraitNotImage"));
      return;
    }
    if (hold) {
      hold(file);
      setOpen(null);
      return;
    }
    if (!characterId || !onChange) return;
    pending.current = target;
    setUploadingFor(target);
    try {
      const url = await uploader.upload(characterId, file);
      if (pending.current !== target || !uploader.isSignedIn()) return;
      if (url) onChange(url);
      else toast.error(t("portraitUploadFailed"));
    } catch (error) {
      if (pending.current !== target) return;
      console.error("Failed to upload portrait:", error);
      toast.error(t("portraitUploadFailed"));
    } finally {
      if (pending.current === target) {
        pending.current = null;
        setUploadingFor(null);
      }
    }
  };

  const elements = (
    <>
      {canUpload && (
        <input
          key={characterId}
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          data-portrait-input
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void handleFile(file);
          }}
        />
      )}
      {Editor && open === target && (
        <LoadFailureBoundary onFailed={() => {
          setOpen(null);
          setMenuFailed(true);
          toast.error(t("portraitUploadFailed"));
        }}>
          <Suspense fallback={null}>
            <PortraitMenu
              Editor={Editor}
              src={src}
              name={shownName}
              uploading={uploading}
              onPick={pickFile}
              onClose={() => setOpen(null)}
              onRemove={() => { if (!pending.current) remove(); }}
              onConfirm={(file) => void handleFile(file)}
            />
          </Suspense>
        </LoadFailureBoundary>
      )}
      <Dialog open={open === "view" && !!src} onOpenChange={(show) => setOpen(show ? "view" : null)}>
        <DialogContent size="reading" className="gap-3 p-4 sm:p-5" data-portrait-dialog>
          <DialogHeader>
            <DialogTitle>{shownName}</DialogTitle>
            <DialogDescription className="sr-only">{t("portraitDialogTitle")}</DialogDescription>
          </DialogHeader>
          {src && (
            <div className="relative mx-auto aspect-square w-full max-w-[65dvh] overflow-hidden rounded-lg bg-muted">
              <Image src={src} alt={t("portraitAlt")} fill unoptimized sizes="65dvh" className="object-contain" />
            </div>
          )}
          {canUpload && (
            <DialogFooter className="flex-row justify-end gap-2 sm:justify-end">
              <Button pending={uploading} type="button" variant="outline" className="min-h-11" disabled={uploading} onClick={pick}>
                <ImagePlus className="size-4" aria-hidden />
                {uploading ? t("portraitUploading") : t("portraitReplace")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={uploading}
                onClick={() => {
                  remove();
                  setOpen(null);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                {t("portraitRemove")}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  );

  return {
    interactive: !!src || canUpload,
    canUpload,
    uploading,
    activate,
    pick,
    label: src ? t("portraitView", { name: shownName }) : t("portraitUpload"),
    elements,
  };
}
