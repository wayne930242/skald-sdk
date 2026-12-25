"use client";

import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { createElement, Suspense, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { COC7E_CLASSIC_SLUG } from "@skald/types/system";
import type { FieldReference } from "@skald/types/schema";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { sheetStoryEntryPort } from "@skald/sheet-sdk/modules/systems/ui/sheet-story-entry-port";
import { useOptionalHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { ListRowBadgeContext } from "@skald/sheet-sdk/modules/character/ui/renderer/list-row-badge-context";
import { EditPanels } from "./editor-host";
import { useCocInteraction } from "./interaction";
import { hostEditionParts } from "./host-edition";
import { useCocPlay } from "./play-context";
import { TemplateSection } from "./template-section";
import { LazyFieldRenderer } from "./template-renderers";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

const CARD = "rounded-2xl border border-border bg-card p-4";

/** The backstory entries in reading order; a schema without one skips it. */
export const BACKSTORY_FIELDS = [
  "backstory_description",
  "backstory_traits",
  "backstory_significantPeople",
  "backstory_treasuredPossessions",
  "backstory_injuries",
  "backstory_myStory",
  "backstory_ideology",
  "backstory_meaningfulLocations",
  "backstory_phobias",
  "backstory_arcane",
  "backstory_encounters",
] as const;

const refs = new Map<string, FieldReference>();
/** One reference per field, so the memoized FieldRenderer keeps it; the card carries the title. */
function ref(fieldId: string): FieldReference {
  const found = refs.get(fieldId) ?? { type: "field-ref", fieldId, label: "" };
  refs.set(fieldId, found);
  return found;
}

/** A text entry, or a list entry with at least one row of text. */
export function hasBackstory(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "";
  if (!Array.isArray(value)) return false;
  return value.some((row) => {
    const text = (row as { text?: unknown } | null)?.text;
    return typeof text === "string" && text.trim() !== "";
  });
}

/**
 * 背景: one card per filled entry, the empty ones on one line with 填寫. Writing the
 * backstory is a play-time edit, so both modes show the same cards, each with today's field
 * (rows, key-connection stars); the talents keep today's section.
 */
export function BackstoryTab() {
  const t = useTranslations("cocPlay.backstory");
  const separator = useTranslations("cocPlay.separator");
  const { schema, data, editable, slug } = useCocPlay();
  const editing = useCocInteraction().mode === "edit";
  const { resolveI18n } = useSchemaI18n();
  const SheetStoryEntry = useOptionalHostPort(sheetStoryEntryPort);
  const companion = slug === COC7E_CLASSIC_SLUG ? null : hostEditionParts;
  const [picking, setPicking] = useState(false);
  const [opened, setOpened] = useState<readonly string[]>([]);
  const fields = BACKSTORY_FIELDS.filter((id) => id in schema.fields).map((id) => ({
    id,
    label: resolveI18n(schema.fields[id].label ?? id),
  }));
  const shown = fields.filter((field) => hasBackstory(data[field.id]) || opened.includes(field.id));
  const empty = fields.filter((field) => !shown.includes(field));
  return (
    <div className="space-y-3" data-coc-backstory-tab>
      {editable && SheetStoryEntry && <PlayLoadBoundary marker="coc">
        {createElement(SheetStoryEntry, { slug, Suggestions: editing ? undefined : companion?.StorySuggestions })}
      </PlayLoadBoundary>}
      {shown.map((field) => (
        <section key={field.id} className={cn(CARD, "space-y-1")} aria-label={field.label} data-coc-backstory={field.id}>
          <h3 className="text-sm font-semibold text-muted-foreground">{field.label}</h3>
          <Suspense fallback={<Skeleton className="h-10 rounded-lg bg-muted/40" aria-hidden="true" />}>
            <ListRowBadgeContext.Provider value={(entry) => entry.locked === true ? t("locked") : undefined}>
              <LazyFieldRenderer fieldRef={ref(field.id)} />
            </ListRowBadgeContext.Provider>
          </Suspense>
          {companion && editable && <PlayLoadBoundary marker="coc"><companion.BackstoryPicker fieldId={field.id} /></PlayLoadBoundary>}
        </section>
      ))}
      {empty.length > 0 && (
        <section className={cn(CARD, "space-y-2")} data-coc-backstory-empty>
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-muted-foreground">{t("unfilled", { names: empty.map((field) => field.label).join(separator("list")) })}</p>
            {editable && (
              <button
                type="button"
                aria-expanded={picking}
                onClick={() => setPicking((open) => !open)}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 font-medium text-accent hover:bg-muted"
              >
                <Plus className="size-4" aria-hidden="true" />
                {t("fill")}
              </button>
            )}
          </div>
          {picking && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("pick")}>
              {empty.map((field) => (
                <button
                  key={field.id}
                  type="button"
                  onClick={() => {
                    setOpened((ids) => [...ids, field.id]);
                    setPicking(false);
                  }}
                  className="min-h-9 rounded-full border border-border px-3 text-sm hover:bg-muted"
                >
                  {field.label}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <TemplateSection id="talents-section" />
      {editing && (
        <PlayLoadBoundary marker="coc">
          <EditPanels.BackstoryExtras />
        </PlayLoadBoundary>
      )}
    </div>
  );
}
