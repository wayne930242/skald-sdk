// modules/character/ui/renderer/renderers/display/image-field.tsx
"use client";

import { toast } from "sonner";
import { portraitChanges, readPortrait } from "@skald/sheet-sdk/modules/character/ui/portrait/portrait-field";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { PendingSpinner } from "@skald/sheet-sdk/components/ui/inline-pending";
import { usePortraitActions, usePortraitUpload, type PortraitActionsInput } from "@skald/sheet-sdk/modules/character/ui/portrait/portrait-actions";
import * as React from "react";
import Image from "next/image";
import type { ImageField } from "@skald/types/schema";
import {
  useSchema,
  useFieldValue,
  useFieldSetter,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { useHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { corePorts } from "@skald/sheet-sdk/modules/systems/ui/core-ports";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { registerFieldRenderer, type FieldRendererProps } from "../../registry";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";

function PortraitFieldActions({ children, ...input }: PortraitActionsInput & { children: React.ReactNode }) {
  const portrait = usePortraitActions(input);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="absolute inset-0 h-full w-full rounded-none p-0 hover:bg-transparent focus-visible:ring-inset print:hidden"
        aria-label={portrait.label}
        pending={portrait.uploading}
        onClick={portrait.activate}
      />
      {!portrait.uploading && children}
      {portrait.elements}
    </>
  );
}

export function ImageFieldRenderer({ field }: FieldRendererProps<ImageField>) {
  const fieldValue = useFieldValue<string>(field.id);
  const setValue = useFieldSetter();
  const { editable, viewMode, printMode, onChange, headerPortraitId, data, schema } = useSchema();
  const showsPortrait = field.id === "portrait" || field.id === headerPortraitId;
  const isPortrait = !printMode && viewMode === "web" && showsPortrait;
  const blocked = showsPortrait && !!schema?.fields?.portrait && schema.fields.portrait.type !== "image";
  const value = showsPortrait && data ? readPortrait(headerPortraitId, data) : fieldValue;
  function changeImage(url: string) {
    if (blocked || printMode || viewMode !== "web") return;
    if (!isPortrait) return setValue(field.id, url);
    for (const [key, value] of Object.entries(portraitChanges(url, headerPortraitId))) setValue(key, value);
  }
  const { t } = useSchemaI18n();
  const { characterId, characterName } = useRollOptional() ?? {};
  const uploader = useHostPort(corePorts.portraitUpload);
  const offersUpload = editable && !blocked && !field.readonly && field.allowUpload !== false;
  // A host without uploads (the local previewer) shows the field as not uploadable
  const uploadable = offersUpload && !!uploader;
  const signedIn = usePortraitUpload();
  const offerEditor = isPortrait && uploadable && !!onChange && !!signedIn?.Editor && !!characterId;
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isMobileViewport, setIsMobileViewport] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    // Keep breakpoint aligned with layout renderer (sm = 640px):
    // portrait mobile behavior should only apply below 640px.
    const query = window.matchMedia("(max-width: 639px)");
    const updateViewport = (event?: MediaQueryListEvent) => {
      setIsMobileViewport(event ? event.matches : query.matches);
    };

    updateViewport();
    query.addEventListener("change", updateViewport);
    return () => query.removeEventListener("change", updateViewport);
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file || !offersUpload) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("characters.chrome.portraitNotImage"));
      return;
    }

    if (!characterId || !uploader) {
      toast.error(t("characters.chrome.portraitUploadFailed"));
      return;
    }

    setIsProcessing(true);
    try {
      const publicUrl = await uploader.upload(characterId, file);
      if (publicUrl) changeImage(publicUrl);
      else toast.error(t("characters.chrome.portraitUploadFailed"));
    } catch (error) {
      console.error("Failed to upload image:", error);
      toast.error(t("characters.chrome.portraitUploadFailed"));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClick = () => {
    if (uploadable && !isProcessing) {
      fileInputRef.current?.click();
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    changeImage("");
  };

  const isPortraitMobileWeb =
    isPortrait && isMobileViewport;
  const resolvedAspectRatio = field.aspectRatio?.replace(":", " / ");
  const remove = value && editable && !blocked && !field.readonly && (
    <button
      type="button"
      onClick={handleRemove}
      className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-destructive text-white print:hidden"
      aria-label={t(isPortrait ? "characters.chrome.portraitRemove" : "sheetUi.removeImage")}
      title={t(isPortrait ? "characters.chrome.portraitRemove" : "sheetUi.removeImage")}
    >
      ×
    </button>
  );

  return (
    <div
      className={cn(
        "relative border-2 border-foreground print:border-black flex items-center justify-center text-3xs text-muted-foreground bg-background overflow-hidden",
        isPortraitMobileWeb && "w-full max-w-[20rem] mx-auto",
        uploadable &&
          !isProcessing &&
          "cursor-pointer hover:border-primary group",
        offersUpload && !uploader && "cursor-not-allowed",
        isProcessing && "opacity-50 cursor-wait",
      )}
      style={{
        width: isPortraitMobileWeb ? "100%" : field.layout?.width || "80px",
        maxWidth: isPortraitMobileWeb ? "20rem" : undefined,
        height: isPortraitMobileWeb ? "auto" : field.layout?.height || "100px",
        marginInline: isPortraitMobileWeb ? "auto" : undefined,
        aspectRatio: resolvedAspectRatio,
      }}
      onClick={offerEditor ? undefined : handleClick}
      aria-disabled={offersUpload && !uploader ? true : undefined}
      title={offersUpload && !uploader ? t("sheetUi.uploadUnavailable") : undefined}
      data-upload-unavailable={offersUpload && !uploader ? "" : undefined}
    >
      {!offerEditor && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          disabled={isProcessing}
        />
      )}

      {isProcessing ? (
        <div role="status" className="flex flex-col items-center gap-0.5">
          <PendingSpinner />
          <span>{t("sheetUi.processing")}</span>
        </div>
      ) : value ? (
        <>
          <Image
            src={value}
            alt=""
            fill
            unoptimized
            style={{ objectFit: "cover" }}
          />
          {!offerEditor && remove}
        </>
      ) : (
        <div className="flex flex-col items-center gap-0.5">
          {uploadable && (
            <svg
              className="w-4 h-4 text-muted-foreground/50"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
          )}
          <span>{isPortrait && uploader ? t("characters.chrome.portraitAlt") : field.placeholder || t("sheetUi.photo")}</span>
        </div>
      )}
      {offerEditor && (
        <PortraitFieldActions
          src={value || null}
          name={characterName ?? ""}
          characterId={characterId}
          editable={editable}
          onChange={changeImage}
        >
          {remove}
        </PortraitFieldActions>
      )}
    </div>
  );
}

// Self-register
registerFieldRenderer("image", ImageFieldRenderer);
