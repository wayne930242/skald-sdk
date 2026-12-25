"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { ScenarioReader } from "@skald/sheet-sdk/modules/scenarios/ui/reader/scenario-reader";
import { AgentChat } from "../agent-chat";
import { LocaleSwitch } from "../previewer-nav";
import { isLocale } from "../systems";
import { Inspector } from "./inspector";
import { PromotionPreview } from "./promotion-preview";
import { Checks, Files, Live, Versions } from "./report";
import { useTrial, type Draft, type Examples, type ImageUrl, type Selection, type Viewport } from "./trial";

export function ScenarioPreviewer({ examples, folders = [] }: { examples: Examples; folders?: readonly string[] }) {
  const locale = useLocale();
  const t = useTranslations("previewer.scenario");
  const [choice, setChoice] = useState<{ id: number; selection: Selection }>({
    id: 0, selection: folders.length ? { kind: "folder", dir: folders[0] } : { kind: "dnd" },
  });
  const [viewport, setViewport] = useState<Viewport>("phone");
  const [shown, setShown] = useState<{ label: string; compiled: boolean }>();
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const select = (selection: Selection) => setChoice((last) => ({ id: last.id + 1, selection }));
  return (
    <main className="min-w-0 wrap-anywhere">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b bg-card px-4 py-3">
        <Link href={`/${locale}`} className="font-mono font-bold underline-offset-4 hover:underline">skald-sdk</Link>
        <h1 className="font-semibold">{t("title")}</h1>
        <div className="flex flex-wrap gap-2">
          {folders.map((dir) => {
            const chosen = choice.selection.kind === "folder" && choice.selection.dir === dir;
            return <Button key={dir} size="sm" variant={chosen ? "default" : "secondary"} className="font-mono"
              aria-pressed={chosen} onClick={() => select({ kind: "folder", dir })}>{dir}</Button>;
          })}
          {(["dnd", "coc", "plain", "cited"] as const).map((kind) => (
            <Button key={kind} size="sm" variant={choice.selection.kind === kind ? "default" : "secondary"}
              aria-pressed={choice.selection.kind === kind} onClick={() => select({ kind })}>{t(kind)}</Button>
          ))}
          <Button size="sm" variant="outline" onClick={() => input.current?.click()}>{t("zip")}</Button>
          <Input ref={input} className="hidden" type="file" accept=".zip,application/zip" aria-label={t("zip")}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) select({ kind: "zip", file });
            }} />
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" className="sm:ms-auto" aria-label={t("size")} value={viewport}
          onValueChange={(value) => { if (value === "phone" || value === "desktop") setViewport(value); }}>
          <ToggleGroupItem value="phone">{t("phone")}</ToggleGroupItem>
          <ToggleGroupItem value="desktop">{t("desktop")}</ToggleGroupItem>
        </ToggleGroup>
        <LocaleSwitch path={(next) => `/${next}/scenario`} />
      </header>
      <div ref={area}>
        <Trial key={choice.id} examples={examples} selection={choice.selection} viewport={viewport} onChecked={setShown} />
      </div>
      {shown && <AgentChat about={shown.label} compiled={shown.compiled} area={area} own={choice.selection.kind === "folder"} />}
    </main>
  );
}

interface TrialProps {
  examples: Examples;
  selection: Selection;
  viewport: Viewport;
  onChecked: (shown: { label: string; compiled: boolean }) => void;
}

function Trial({ selection, examples, viewport, onChecked }: TrialProps) {
  const t = useTranslations("previewer.scenario");
  const trial = useTrial(selection, examples);
  const newest = trial && (trial.failed ?? trial.report);
  useEffect(() => { if (newest) onChecked({ label: newest.label, compiled: newest.ok }); }, [newest, onChecked]);
  if (!trial) return <p role="status" className="p-5">{t("checking")}</p>;
  const { report, imageUrl, failed, live } = trial;
  return (
    <>
      <Versions report={failed ?? report} />
      {live && <Live report={failed ?? report} stale={!!failed} {...live} />}
      {failed && <div className="p-4"><Checks report={failed} /></div>}
      {report.ok ? (
        <Workspace draft={report} imageUrl={imageUrl} viewport={viewport} dir={selection.kind === "folder" ? selection.dir : undefined} examples={selection.kind === "plain" || selection.kind === "cited" ? examples : undefined} />
      ) : (
        <div className="grid gap-5 md:grid-cols-[18rem_minmax(0,1fr)]">
          <Files report={report} />
          <div className="order-first p-4 md:order-last"><Checks report={report} /></div>
        </div>
      )}
    </>
  );
}

function Workspace({ draft, imageUrl, viewport, examples, dir }: {
  draft: Draft; imageUrl: ImageUrl; viewport: Viewport; examples?: Examples; dir?: string;
}) {
  const t = useTranslations("previewer.scenario");
  const ui = useLocale();
  const p = useTranslations("scenarios.promotion");
  const [promotion, setPromotion] = useState(false);
  const [chosen, setLocale] = useState(ui);
  // A save can take away the language that was open.
  const locale = isLocale(chosen) && draft.document.locales[chosen] ? chosen : draft.document.defaultLocale;
  const reader = useRef<HTMLDivElement>(null);
  const navigate = (anchor: string) => {
    const target = Array.from(reader.current?.querySelectorAll<HTMLElement>("[id]") ?? []).find((node) => node.id === anchor);
    target?.scrollIntoView?.({ block: "start", inline: "nearest" });
    target?.focus({ preventScroll: true });
  };
  // Includes links in the reader's portalled cards. Never write draft IDs into the host URL.
  const follow = (event: MouseEvent) => {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const href = event.target.closest("a")?.getAttribute("href");
    if (!href?.startsWith("#")) return;
    event.preventDefault();
    navigate(href.slice(1));
  };
  const phone = viewport === "phone";
  const tabs = <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2">
    <Button size="sm" variant={promotion ? "default" : "secondary"} aria-pressed={promotion} onClick={() => setPromotion(true)}>{p("preview")}</Button>
    <Button size="sm" variant={promotion ? "secondary" : "default"} aria-pressed={!promotion} onClick={() => setPromotion(false)}>{p("chapters")}</Button>
    <ToggleGroup type="single" size="sm" value={locale} aria-label={t("reading")}
      onValueChange={(value) => { if (isLocale(value) && draft.document.locales[value]) setLocale(value); }}>
      {draft.meta.locales.map((lang) => <ToggleGroupItem key={lang} value={lang} lang={lang}>{t(`languages.${lang}`)}</ToggleGroupItem>)}
    </ToggleGroup>
  </div>;
  if (promotion) return <>{tabs}<PromotionPreview draft={draft} locale={locale} imageUrl={imageUrl} viewport={viewport} /></>;
  return (
    <div className={phone
      ? "grid items-start gap-4 lg:grid-cols-[minmax(12rem,20%)_392px_minmax(0,1fr)] xl:gap-8"
      : "grid grid-cols-1 items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]"}>
      <Files report={draft} />
      <div className={phone ? "order-first mx-auto mt-4 w-full max-w-[392px] min-w-0 lg:order-none" : "order-first min-w-0 lg:col-span-2"}>
        {tabs}
        <div ref={reader} role="region" aria-label={t("reader")} tabIndex={0} onClick={follow}
          className="mx-auto h-[min(800px,75dvh)] max-w-[1442px] overflow-auto overscroll-contain rounded-[22px] border bg-background">
          <div lang={locale} className={phone ? "px-4 pb-5" : "w-[1440px] p-8"}>
            <ScenarioReader payload={draft.document} licence={draft.meta.licence} derivedFrom={draft.meta.derivedFrom}
              preferredLocale={locale} headingLevel={2} assetBaseUrl="" storageKey=""
              localPreview={{ viewport, imageUrl, navigate, locale, onLocaleChange: setLocale }} />
          </div>
        </div>
      </div>
      <Inspector draft={draft} locale={locale} navigate={navigate} imageUrl={imageUrl} examples={examples} dir={dir} />
    </div>
  );
}
