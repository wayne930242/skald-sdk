"use client";

import { MapPin, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { ToneChip } from "@skald/sheet-sdk/components/session-kit/badges";
import { FlowBlocks, ScenarioImageView } from "./blocks";
import { useScenarioReader } from "./reader-context";

const cardClass = "my-4 rounded-lg border bg-card p-4";

/** An NPC's stat block, with the host's action (S5 adds it to the table). */
export function NpcCardBody({ id }: { id: string }) {
  const t = useTranslations("scenarios");
  const { text, inventory, renderNpcAction } = useScenarioReader();
  const npc = Object.hasOwn(text.npcs, id) ? text.npcs[id] : undefined;
  if (!npc) return null;
  const citations = inventory?.find((item) => (item.kind === "pc" || item.kind === "npc") && item.sheet === id)?.citations;
  return (
    <>
      <ToneChip tone="neutral">{t(`npc.role.${npc.role}`)}</ToneChip>
      {npc.summary && <p className="text-muted-foreground mt-2 text-sm">{npc.summary}</p>}
      <FlowBlocks blocks={npc.statBlock} scope={{ inCard: true }} />
      {citations?.map(({ field, book, locator }, index) => (
        <div key={index} className="bg-muted text-muted-foreground mt-2 rounded-lg px-3 py-2 text-sm wrap-anywhere">
          {field && <p className="font-medium">{field}</p>}
          <p>{t("reader.card.reference", { book })}</p>
          {locator && <p>{locator}</p>}
        </div>
      ))}
      {renderNpcAction && <div className="mt-3 flex flex-wrap gap-2">{renderNpcAction(id)}</div>}
    </>
  );
}

export function LocationCardBody({ id }: { id: string }) {
  const { text } = useScenarioReader();
  const location = Object.hasOwn(text.locations, id) ? text.locations[id] : undefined;
  if (!location) return null;
  return (
    <>
      {location.image && <ScenarioImageView name={location.image} alt={location.name} />}
      <FlowBlocks blocks={location.blocks} scope={{ inCard: true }} />
    </>
  );
}

export function NpcCard({ id }: { id: string }) {
  const t = useTranslations("scenarios.reader.card");
  const { text } = useScenarioReader();
  const npc = Object.hasOwn(text.npcs, id) ? text.npcs[id] : undefined;
  if (!npc) return null;
  return (
    <div role="group" aria-label={npc.name} className={cardClass}>
      <p className="flex items-center gap-2 font-semibold">
        <UserRound className="size-4 shrink-0" aria-hidden />
        <span>{npc.name}</span>
        <span className="sr-only">{t("npc")}</span>
      </p>
      <NpcCardBody id={id} />
    </div>
  );
}

export function LocationCard({ id }: { id: string }) {
  const t = useTranslations("scenarios.reader.card");
  const { text } = useScenarioReader();
  const location = Object.hasOwn(text.locations, id) ? text.locations[id] : undefined;
  if (!location) return null;
  return (
    <div role="group" aria-label={location.name} className={cardClass}>
      <p className="flex items-center gap-2 font-semibold">
        <MapPin className="size-4 shrink-0" aria-hidden />
        <span>{location.name}</span>
        <span className="sr-only">{t("location")}</span>
      </p>
      <LocationCardBody id={id} />
    </div>
  );
}
