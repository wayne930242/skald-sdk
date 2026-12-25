import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@skald/sheet-sdk/components/ui/dialog";
import { resolveScenarioSeedLicence } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { ScenarioAttribution } from "@skald/sheet-sdk/modules/scenarios/ui/reader/attribution";
import { LocationCard, NpcCard } from "@skald/sheet-sdk/modules/scenarios/ui/reader/cards";
import { ScenarioReaderProvider, type ScenarioCardRef } from "@skald/sheet-sdk/modules/scenarios/ui/reader/reader-context";
import type { Locale } from "../systems";
import type { ScenarioPreview } from "../scenario-preview-input";
import { OpenSheet } from "./character-sheet";
import type { Reading } from "./inspector";
import { checkExample, type Draft, type Examples, type ImageUrl } from "./trial";

function SheetFields({ draft, id }: { draft: Draft; id: string }) {
  const t = useTranslations("previewer.scenario");
  const sheets = draft.document.sheets;
  if (!Object.hasOwn(sheets, id)) return null;
  return (
    <div className="my-3 space-y-2">
      <h3 className="font-semibold">{t("raw")} · <code>sheets/{id}.json</code></h3>
      <pre className="max-h-80 overflow-auto rounded-card bg-primary p-4 font-mono text-xs leading-6 whitespace-pre-wrap text-primary-foreground">{JSON.stringify(sheets[id], null, 2)}</pre>
    </div>
  );
}

function Origin({ draft, locale }: Reading) {
  const text = draft.document.locales[locale]!;
  return (
    <div className="text-sm text-muted-foreground">
      <p>{text.title} · {draft.meta.licence}</p>
      {text.credits.map((line, index) => <p key={index}>{line}</p>)}
    </div>
  );
}

export function Cards({ draft, locale, imageUrl, navigate }: Reading & { imageUrl: ImageUrl; navigate: (anchor: string) => void }) {
  const t = useTranslations("previewer.scenario");
  const text = draft.document.locales[locale]!;
  const cards: ScenarioCardRef[] = [
    ...Object.keys(text.npcs).map((id) => ({ kind: "npc" as const, id })),
    ...Object.keys(text.locations).map((id) => ({ kind: "location" as const, id })),
  ];
  const [selected, openCard] = useState<ScenarioCardRef>();
  const card = selected ?? cards[0];
  if (!card) return <p>{t("noCards")}</p>;
  return (
    <div className="text-sm" onClick={(event) => {
      const link = event.target instanceof Element && event.target.closest("a")?.getAttribute("href");
      if (link && link.startsWith("#")) { event.preventDefault(); navigate(link.slice(1)); }
    }}>
      <div className="flex max-h-48 flex-wrap gap-2 overflow-auto">
        {cards.map(({ kind, id }) => {
          const active = card.kind === kind && card.id === id;
          return <Button key={`${kind}:${id}`} size="sm" className="h-auto max-w-full whitespace-normal" variant={active ? "default" : "secondary"}
            aria-pressed={active} onClick={() => openCard({ kind, id })}>
            {kind === "npc" ? text.npcs[id].name : text.locations[id].name} · {kind}:{id}
          </Button>;
        })}
      </div>
      <ScenarioReaderProvider value={{ text, images: draft.document.images, inventory: draft.document.inventory, assetBaseUrl: "", localImageUrl: imageUrl, openCard }}>
        {card.kind === "npc" ? <NpcCard id={card.id} /> : <LocationCard id={card.id} />}
      </ScenarioReaderProvider>
      <Origin draft={draft} locale={locale} />
      {card.kind === "npc" && Object.hasOwn(draft.document.sheets, card.id)
        && <OpenSheet key={card.id} sheet={draft.document.sheets[card.id]} name={text.npcs[card.id].name} />}
      {card.kind === "npc" && <SheetFields draft={draft} id={card.id} />}
    </div>
  );
}

export function Sources({ draft, locale, examples }: Reading & { examples?: Examples }) {
  const t = useTranslations("previewer.scenario");
  const { document, meta } = draft;
  const text = document.locales[locale]!;
  const pack = document.seedPack;
  return (
    <div className="space-y-3 text-sm [&_footer]:mt-3">
      {examples && (
        <Dialog>
          <DialogTrigger asChild><Button>{t("compare")}</Button></DialogTrigger>
          <DialogContent size="reading" closeLabel={t("close")} aria-describedby={undefined}>
            <DialogHeader><DialogTitle>{t("compare")}</DialogTitle></DialogHeader>
            <Comparison examples={examples} locale={locale} />
          </DialogContent>
        </Dialog>
      )}
      <h2 className="text-base font-semibold">{text.title} · {meta.key} {meta.system}</h2>
      <ScenarioAttribution locale={locale} licence={meta.licence} derivedFrom={meta.derivedFrom} credits={text.credits} />
      {meta.sources.map(({ file, sha256 }, index) => <p key={index}>{file} · <code>sha256:{sha256}</code></p>)}
      {document.inventory?.map((item) => item.citations?.length ? (
        <section key={item.key} className="space-y-1 rounded-card bg-muted p-3">
          <h3 className="font-semibold">{t(`kinds.${item.kind}`)} · {item.key}{"sheet" in item && ` · ${text.npcs[item.sheet].name}`}</h3>
          {item.citations.map(({ field, book, locator }, index) => <p key={index}>{[field, book, locator].filter(Boolean).join(" · ")}</p>)}
        </section>
      ) : null)}
      {Object.keys(document.sheets).map((id) => <SheetFields key={id} draft={draft} id={id} />)}
      {pack && <section>
        <h3 className="font-semibold">{pack.document.locales[locale]?.title}</h3>
        <ScenarioAttribution locale={locale} licence={resolveScenarioSeedLicence(pack, meta.licence)} derivedFrom={pack.derivedFrom}
          credits={pack.document.locales[locale]?.credits ?? []} />
        {pack.document.seeds.map((seed) => seed.locales[locale]?.source && <p key={seed.key}>{seed.key} · {seed.locales[locale]?.source}</p>)}
      </section>}
    </div>
  );
}

function Comparison({ examples, locale }: { examples: Examples; locale: Locale }) {
  const t = useTranslations("previewer.scenario");
  const [pair, setPair] = useState<ScenarioPreview[]>();
  useEffect(() => {
    let active = true;
    void Promise.all([checkExample(examples.plain), checkExample(examples.cited)]).then((results) => {
      if (active) setPair(results);
    });
    return () => { active = false; };
  }, [examples]);
  if (!pair) return <p role="status">{t("checking")}</p>;
  const manifest = examples.cited.files.find(([path]) => path === "scenario.yaml")?.[1];
  return (
    <div className="grid min-w-0 gap-5 text-sm wrap-anywhere lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="min-w-0 rounded-card bg-primary p-4 text-primary-foreground">
        <p className="mb-3 font-mono">{examples.cited.label}/scenario.yaml</p>
        <pre className="overflow-auto text-xs leading-6">{manifest}</pre>
      </div>
      <div>
        <div className="grid gap-4 sm:grid-cols-2">
          {pair.map((draft, index) => (
            <section key={draft.label} className="min-w-0">
              <h3 className="font-semibold">{t(index === 0 ? "plain" : "cited")}</h3>
              {draft.ok && draft.document.locales[locale] ? <>
                <ScenarioReaderProvider value={{ text: draft.document.locales[locale], inventory: draft.document.inventory,
                  images: draft.document.images, assetBaseUrl: "", localImageUrl: () => undefined, openCard: () => {} }}>
                  <NpcCard id="pilot" />
                </ScenarioReaderProvider>
                <Origin draft={draft} locale={locale} />
              </> : <p role="alert">{t("exampleError")}</p>}
            </section>
          ))}
        </div>
        {pair.every((draft) => draft.ok) && <p className="mt-5 rounded-card border bg-card p-4">{t("optional")}</p>}
      </div>
    </div>
  );
}
