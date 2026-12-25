"use client";

import { useLocale, useTranslations } from "next-intl";
import { EntriesRenderer } from "../../reference/entries-renderer";
import type { LocalizedBlock } from "../../reference/sources";
import { StatBlock } from "../../reference/stat-block";
import { DND_SRD_CATALOG_ID } from "../domain/creature";
import { CreatureIntl, useCreatureNames, useCreatureRenderContext, useSrdCreature } from "./creature-intl";

/**
 * A bestiary creature as the bestiary previews it before the GM puts it on the table: the SRD
 * stat block in the reader's language, read-only, with its attribution.
 */
export function DndCreaturePreview({ catalogId, entryId }: { catalogId: string; entryId: string }) {
  return (
    <CreatureIntl>
      <PreviewBody catalogId={catalogId} entryId={entryId} />
    </CreatureIntl>
  );
}

function PreviewBody({ catalogId, entryId }: { catalogId: string; entryId: string }) {
  const t = useTranslations("play.creature");
  const locale = useLocale();
  const entry = useSrdCreature(catalogId === DND_SRD_CATALOG_ID ? `creature:${entryId}` : undefined, locale);
  const nameOf = useCreatureNames();
  const render = useCreatureRenderContext({});
  if (entry === undefined) return <p className="text-sm text-muted-foreground" role="status">{t("loading")}</p>;
  if (entry === null) return <p className="text-sm text-muted-foreground" role="status">{t("unavailable", { ref: entryId })}</p>;
  return (
    <div className="min-w-0 space-y-2 text-sm" data-dnd-creature-preview={entryId}>
      <StatBlock meta={entry.meta} blocks={entry.blocks} context={render} nameOf={nameOf}
        renderBlock={(block: LocalizedBlock) => <EntriesRenderer entries={[block.block]} context={render} />} />
      <p className="text-2xs text-muted-foreground">{t("attribution")}</p>
    </div>
  );
}
