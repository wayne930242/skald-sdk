import { createTranslator, useTranslations } from "next-intl";
import en from "../../messages/en.json";
import zhTW from "../../messages/zh-TW.json";
import { Fragment, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@skald/sheet-sdk/components/ui/tabs";
import { scenarioMysteries } from "@skald/sheet-sdk/modules/scenarios/domain/mysteries/document";
import { previewScenarioCasting, scenarioTableSettings, type ScenarioImportItem } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { ScenarioReaderProvider } from "@skald/sheet-sdk/modules/scenarios/ui/reader/reader-context";
import { sceneSearchIndex, searchScenes } from "@skald/sheet-sdk/modules/scenarios/ui/reader/reader-text";
import { ScenarioToc } from "@skald/sheet-sdk/modules/scenarios/ui/reader/toc";
import type { Locale } from "../systems";
import { AddContent } from "./add-content";
import { Handout } from "./handout";
import { MapView } from "./map-view";
import { Material } from "./materials";
import { Cards, Sources } from "./sources";
import { Checks } from "./report";
import type { Draft, Examples, ImageUrl } from "./trial";

export interface Reading {
  draft: Draft;
  locale: Locale;
}

type Navigate = (anchor: string) => void;
const panels = ["toc", "cards", "sources", "pages", "inventory"] as const;

export function Inspector({ draft, locale, navigate, imageUrl, examples, dir }: Reading & {
  navigate: Navigate; imageUrl: ImageUrl; examples?: Examples; dir?: string;
}) {
  const t = useTranslations("previewer.scenario");
  return (
    <Tabs defaultValue="inventory" className="min-w-0 gap-4 p-4 lg:max-h-[85dvh] lg:overflow-y-auto lg:ps-0">
      <TabsList aria-label={t("inspect")} className="h-auto max-w-full flex-wrap justify-start gap-1 rounded-none bg-transparent p-0">
        {panels.map((key) => (
          <TabsTrigger key={key} value={key} className="h-9 flex-none rounded-full bg-muted px-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            {t(key)}
          </TabsTrigger>
        ))}
      </TabsList>
      <Checks report={draft} />
      <TabsContent value="toc"><Contents draft={draft} locale={locale} navigate={navigate} /></TabsContent>
      <TabsContent value="cards"><Cards draft={draft} locale={locale} imageUrl={imageUrl} navigate={navigate} /></TabsContent>
      <TabsContent value="sources"><Sources draft={draft} locale={locale} examples={examples} /></TabsContent>
      <TabsContent value="pages"><Pages draft={draft} locale={locale} /></TabsContent>
      <TabsContent value="inventory"><Inventory draft={draft} locale={locale} imageUrl={imageUrl} dir={dir} /></TabsContent>
    </Tabs>
  );
}

function Contents({ draft, locale, navigate }: Reading & { navigate: Navigate }) {
  const [query, setQuery] = useState("");
  const text = draft.document.locales[locale]!;
  const index = useMemo(() => sceneSearchIndex(text), [text]);
  return (
    <ScenarioToc chapters={text.chapters} mysteries={scenarioMysteries(draft.document, text)} query={query}
      onQueryChange={setQuery} results={searchScenes(index, query)} currentSceneId={null} landmark
      onNavigate={(event, anchor) => { event.preventDefault(); navigate(anchor); }} />
  );
}

const recipient = {
  en: createTranslator({ locale: "en", messages: en.previewer.scenario }),
  "zh-TW": createTranslator({ locale: "zh-TW", messages: zhTW.previewer.scenario }),
};

function exampleCode(position: number) {
  let code = "";
  for (let n = position; n > 0; n = Math.floor((n - 1) / 26)) {
    code = String.fromCharCode(65 + (n - 1) % 26) + code;
  }
  return code;
}

/** Kinds whose content follows in a row of its own, under the same line. */
const hasDetails = (kind: string) => ["handout", "map", "encounter", "deck", "roll-table"].includes(kind);

function Inventory({ draft, locale, imageUrl, dir }: Reading & { imageUrl: ImageUrl; dir?: string }) {
  const { document, meta } = draft;
  const t = useTranslations("previewer.scenario");
  const entries = document.inventory ?? [];
  const codes = new Map(entries.filter(item => item.kind === "pc").map((item, i) => [item.key, exampleCode(i + 1)]));
  const text = document.locales[locale]!;
  return (
    <div className="space-y-3 text-sm">
      <h2 className="text-base font-semibold">{t("inventory")}</h2>
      <p className="text-muted-foreground">
        {entries.length ? t("stable") : t("noItems")} {codes.size > 0 && t("exampleCodes")}
      </p>
      {dir !== undefined && <AddContent dir={dir} draft={draft} locale={locale} />}
      {entries.length > 0 && (
        <table className="w-full table-fixed text-start">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th className="w-1/4 p-2 text-start">{t("kind")}</th>
              <th className="w-1/4 p-2 text-start">{t("key")}</th>
              <th className="p-2 text-start">{t("name")} ({meta.locales.join(" / ")})</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((item) => (
              <Fragment key={item.key}>
                <tr className={hasDetails(item.kind) ? "align-top" : "border-b align-top"}>
                  <td className="p-2">{t(`kinds.${item.kind}`)}</td>
                  <td className="p-2 font-mono">{item.key}</td>
                  <td className="p-2">
                    {meta.locales.map((lang) => "sheet" in item ? document.locales[lang]?.npcs[item.sheet]?.name : item.locales[lang]?.title).join(" / ")}
                    {item.kind === "pc" && <div className="mt-1 rounded-md bg-muted p-2">
                      <strong>{t("casting")}</strong>
                      {meta.locales.map((lang) => {
                        const label = recipient[lang]("anonymous", { code: codes.get(item.key)! });
                        const copy = previewScenarioCasting(item.casting, lang, label);
                        return <p key={lang} lang={lang}>{lang}: {copy.label} {copy.blurb}</p>;
                      })}
                    </div>}
                  </td>
                </tr>
                {(item.kind === "map" || item.kind === "encounter" || item.kind === "deck" || item.kind === "roll-table") && (
                  <tr className="border-b">
                    <td colSpan={3} className="p-2 pb-4" data-material={item.kind}>
                      <ScenarioReaderProvider value={{ text, images: document.images, assetBaseUrl: "", localImageUrl: imageUrl, openCard: () => {} }}>
                        {item.kind === "map"
                          ? <MapView dir={dir} item={item} src={imageUrl(document.images[item.image].assetPath) ?? ""} locale={locale} locales={meta.locales} />
                          : <Material item={item} locale={locale} />}
                      </ScenarioReaderProvider>
                    </td>
                  </tr>
                )}
                {item.kind === "handout" && (
                  <tr className="border-b">
                    <td colSpan={3} className="pb-4">
                      <HandoutItem item={item} locale={locale} images={document.images} imageUrl={imageUrl} dir={dir} manifest={draft.manifest} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      {document.seedPack && <p>{t("seeds", { count: document.seedPack.document.seeds.length })}</p>}
      {document.newTable && <p>{t("setupOnly")}</p>}
    </div>
  );
}

function HandoutItem({ item, locale, images, imageUrl, dir, manifest }: {
  item: Extract<ScenarioImportItem, { kind: "handout" }>; locale: Locale; images: Draft["document"]["images"]; imageUrl: ImageUrl;
  dir?: string; manifest?: string;
}) {
  const { title, caption, body, back } = item.locales[locale]!;
  const image = item.image === undefined ? undefined : images[item.image];
  const src = image && imageUrl(image.assetPath);
  const { imageWidth, imageAlign } = item;
  const picture = useMemo(() => image && src ? { src, width: image.width, height: image.height, caption, imageWidth, imageAlign } : undefined,
    [image, src, caption, imageWidth, imageAlign]);
  const edit = dir && manifest ? { dir, handout: item.key, manifest } : undefined;
  return <Handout title={title} body={body} back={back} style={item.style} picture={picture} edit={edit} />;
}

function Pages({ draft: { document }, locale }: Reading) {
  const t = useTranslations("previewer.scenario");
  const setup = scenarioTableSettings(document, "new");
  const authored = document.newTable?.brightness;
  return (
    <div className="space-y-3 text-sm">
      <h2 className="text-base font-semibold">{t("pages")}</h2>
      <p>{t("setupOnly")}</p>
      <p className="text-muted-foreground">{t("defaults")}</p>
      <p>{t("hidden")} {setup?.hiddenTabs?.length ? setup.hiddenTabs.map((tab) => `${t(`tabs.${tab}`)} (${tab})`).join(t("separator")) : t("none")}</p>
      {setup?.genre && <p>{t("genre")} {t(`themes.${setup.genre}`)} ({setup.genre})</p>}
      {setup?.brightness && <p>{t("brightness")} {t(`modes.${setup.brightness}`)}</p>}
      {authored && authored !== setup?.brightness && (
        <p className="text-muted-foreground">{t("ignoredBrightness", { mode: t(`modes.${authored}`) })}</p>
      )}
      {setup?.houseRules && <p className="whitespace-pre-wrap">{t("rules")} {setup.houseRules[locale]}</p>}
      {setup?.config && <pre className="overflow-auto rounded-card bg-muted p-3">{JSON.stringify(setup.config, null, 2)}</pre>}
    </div>
  );
}
