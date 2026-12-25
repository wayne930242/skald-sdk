"use client";

import { copyListSeparator } from "@skald/sheet-sdk/i18n/copy-separators";
import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";
import { createElement, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { characterPicture } from "@skald/dice";
import { usePortraitActions } from "@skald/sheet-sdk/modules/character/ui/portrait/portrait-actions";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { useOptionalHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { sheetStoryEntryPort } from "@skald/sheet-sdk/modules/systems/ui/sheet-story-entry-port";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { EditLayer, EditSlot, usePlay } from "./play-context";
import { displayName } from "./row-text";
import { rows, text } from "./play-model";
import { originName } from "./sheet-names";
import { useSheetNames } from "./use-sheet-names";
import { CARD, CARD_TITLE } from "./card-styles";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

/** Longer than this (characters or lines) starts folded, with a toggle to read it all. */
const FOLD_CHARS = 360;
const FOLD_LINES = 6;

function needsFold(value: string): boolean {
  return value.length > FOLD_CHARS || value.split("\n").length > FOLD_LINES;
}

/** A player's own long text (appearance, backstory): kept as written, folded when long. */
function LongText({ value, id }: { value: string; id: string }) {
  const t = useTranslations("play.character");
  const [open, setOpen] = useState(false);
  const fold = needsFold(value);
  return (
    <div>
      <p
        id={id}
        className={cn("whitespace-pre-wrap break-words text-base leading-7", fold && !open && "line-clamp-6")}
        data-play-long-text
      >
        {value}
      </p>
      {fold && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((shown) => !shown)}
          className="mt-1 inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-accent hover:bg-muted"
        >
          {open ? t("showLess") : t("showMore")}
        </button>
      )}
    </div>
  );
}

function Portrait({ name }: { name: string }) {
  const t = useTranslations("play.character");
  const { values, editable, write } = usePlay();
  const characterId = useRollOptional()?.characterId ?? null;
  const { src, initial } = characterPicture(values, name);
  const portrait = usePortraitActions({
    src,
    name,
    characterId,
    editable,
    onChange: editable ? (url) => write({ portrait: url }) : null,
  });
  // A phone keeps the portrait to a 7rem column beside the name, so the name shows on the first screen.
  const frame = "relative mx-auto aspect-square w-full max-w-[18rem] overflow-hidden rounded-xl border border-border bg-muted";
  return (
    <div className="space-y-2" data-play-portrait>
      {src ? (
        <button
          type="button"
          onClick={portrait.activate}
          aria-label={portrait.label}
          className={cn(frame, "block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2")}
        >
          <Image src={src} alt="" fill unoptimized sizes="18rem" className="object-cover" />
          {portrait.uploading && (
            <span className="absolute inset-0 flex items-center justify-center bg-background/60">
              <InlinePending />
            </span>
          )}
        </button>
      ) : (
        <div className={cn(frame, "flex flex-col items-center justify-center gap-3 p-2 text-center @lg:p-4")} data-play-portrait-empty>
          <span className="font-display text-2xl text-muted-foreground @lg:text-4xl" aria-hidden>{initial}</span>
          <p className="sr-only text-sm text-muted-foreground @lg:not-sr-only">{t("noPortrait")}</p>
          {portrait.canUpload && (
            <button
              aria-busy={portrait.uploading || undefined}
              type="button"
              onClick={portrait.pick}
              disabled={portrait.uploading}
              aria-label={portrait.uploading ? t("uploading") : t("upload")}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-2 text-sm font-medium hover:bg-muted disabled:opacity-60 @lg:px-4"
            >
              {portrait.uploading ? <InlinePending label={t("uploading")} /> : <ImagePlus className="size-4" aria-hidden />}
              <span className="hidden @lg:inline" aria-hidden>{portrait.uploading ? t("uploading") : t("upload")}</span>
            </button>
          )}
        </div>
      )}
      {portrait.elements}
    </div>
  );
}

function Summary() {
  const copyListPunctuation = copyListSeparator(useLocale());
  const t = useTranslations("play.character");
  const tField = useTranslations("field");
  const tOption = useTranslations("option");
  const { values } = usePlay();
  const { names } = useSheetNames();
  const name = text(values.name).trim();
  const species = [originName(values, "species", names), text(values.lineage)].map((part) => part.trim()).filter(Boolean).join(copyListPunctuation);
  const alignment = text(values.alignment);
  const alignmentKey = `alignment.${alignment}`;
  const facts: Array<[string, string]> = [
    [tField("species"), species],
    [tField("background"), originName(values, "background", names)],
    [tField("alignment"), alignment && tOption.has(alignmentKey) ? tOption(alignmentKey) : alignment],
  ];
  return (
    <div className="min-w-0 space-y-3">
      <div>
        <h2 className={cn("font-display text-2xl leading-tight", !name && "text-muted-foreground")} data-play-character-name>
          {name || t("unnamed")}
        </h2>
        {/* The class line and 升級 are in the sheet's header strip (class-header.tsx), on every tab. */}
      </div>
      <dl className="grid gap-x-3 gap-y-2 text-base sm:grid-cols-[auto_minmax(0,1fr)]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-sm text-muted-foreground sm:pt-0.5">{label}</dt>
            <dd className={cn("-mt-1.5 sm:mt-0", !value && "text-muted-foreground")}>{value || t("blank")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * A card with its ✎ (plan-uat2 §3.2): an editor of the sheet edits it in place, in play too; the
 * editor is a part of the edit layer, loaded on the first ✎.
 */
function EditableCard({ title, field, children, ...props }: { title: string; field: "appearance" | "backstory" | "notes" | "languages"; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  const tCommon = useTranslations("common");
  const { editable, update } = usePlay();
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  // The editor unmounts on 儲存 or 取消: the focus goes back to ✎, not to the page.
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    trigger.current?.focus();
  }, [editing]);
  const done = () => {
    refocus.current = true;
    setEditing(false);
  };
  return (
    <section className={CARD} aria-label={title} {...props}>
      <header className="flex items-center justify-between gap-2">
        <h3 className={CARD_TITLE}>{title}</h3>
        {editable && update && !editing && (
          <button ref={trigger} type="button" onClick={() => setEditing(true)} aria-label={`${tCommon("edit")} ${title}`} className="-my-2 size-11 rounded-md text-muted-foreground hover:bg-muted sm:size-9">
            ✎
          </button>
        )}
      </header>
      {editing ? (
        <PlayLoadBoundary marker="dnd" fallback={null}>
          {field === "languages" ? <EditLayer part="languages" onDone={done} /> : <EditLayer part="text" field={field} onDone={done} />}
        </PlayLoadBoundary>
      ) : (
        children
      )}
    </section>
  );
}

function TextCard({ field }: { field: "appearance" | "backstory" | "notes" }) {
  const t = useTranslations("play.character");
  const tField = useTranslations("field");
  const { values, editable, update, system } = usePlay();
  const SheetStoryEntry = useOptionalHostPort(sheetStoryEntryPort);
  const title = tField(field);
  const value = text(values[field]);
  return (
    <EditableCard title={title} field={field} data-play-character-text={field}>
      <div className="mt-2">
        {value.trim() ? (
          <LongText value={value.trim()} id={`play-character-${field}`} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("notWritten")}</p>
        )}
      </div>
      {field === "backstory" && editable && update && SheetStoryEntry && <PlayLoadBoundary marker="dnd">
        {createElement(SheetStoryEntry, { slug: system.config.id })}
      </PlayLoadBoundary>}
    </EditableCard>
  );
}

function Languages() {
  const tField = useTranslations("field");
  const tFeatures = useTranslations("play.features");
  const { values, reference } = usePlay();
  const names = rows(values.languages).map((row) => displayName(reference, row).trim()).filter(Boolean);
  const title = tField("languages");
  return (
    <EditableCard title={title} field="languages" data-play-languages>
      {names.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{tFeatures("empty")}</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {names.map((item, index) => (
            <li key={`${item}-${index}`} className="rounded-full bg-muted/60 px-2.5 py-1 text-sm">
              {item}
            </li>
          ))}
        </ul>
      )}
    </EditableCard>
  );
}

/**
 * The 角色 tab (play view, first and default): who the character is before what it does. The
 * official sheet's page 2 identity boxes (portrait, appearance, backstory and alignment, languages)
 * plus the page 1 name line and the notes. An editor writes the text and languages here (✎) and
 * can upload or replace the portrait; the portrait opens large for anyone.
 */
export function CharacterTab() {
  const { values } = usePlay();
  const name = text(values.name).trim();
  return (
    <div className="@container space-y-3" data-play-character-tab>
      <section className={cn(CARD, "grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-4 @lg:grid-cols-[minmax(11rem,15rem)_minmax(0,1fr)]")} data-play-identity>
        <Portrait name={name} />
        <EditSlot part="identity"><Summary /></EditSlot>
      </section>
      <EditSlot part="vitals" />
      <TextCard field="appearance" />
      <TextCard field="backstory" />
      <Languages />
      <TextCard field="notes" />
    </div>
  );
}
