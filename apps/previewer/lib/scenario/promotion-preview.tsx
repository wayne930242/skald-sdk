import { useEffect, useState } from "react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import en from "@skald/sheet-sdk/modules/scenarios/messages/en.json";
import zh from "@skald/sheet-sdk/modules/scenarios/messages/zh-TW.json";
import { resolvePromotionPage } from "@skald/sheet-sdk/modules/scenarios/promotion";
import { ScenarioPromotionPage } from "@skald/sheet-sdk/modules/scenarios/ui/promotion/scenario-promotion";
import { getSystemConfig, getSystemMessages, loadSystemMessages, type Locale } from "../systems";
import type { Draft, ImageUrl, Viewport } from "./trial";

function useSystemName(slug: string | null, locale: Locale) {
  const t = useTranslations("previewer.systems");
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!slug) return;
    let active = true;
    void loadSystemMessages(slug, locale)?.then(() => { if (active) refresh(n => n + 1); }, () => undefined);
    return () => { active = false; };
  }, [slug, locale]);
  if (!slug) return null;
  const { system } = getSystemMessages(slug, locale);
  return system && typeof system === "object" && "name" in system && typeof system.name === "string"
    ? system.name : t.has(slug) ? t(slug) : getSystemConfig(slug)?.name ?? slug;
}

interface Props {
  draft: Draft;
  locale: Locale;
  imageUrl: ImageUrl;
  viewport: Viewport;
}

export function PromotionPreview({ draft: { document, meta }, locale, imageUrl, viewport }: Props) {
  const t = useTranslations("scenarios.promotion");
  const [reduced, setReduced] = useState(false);
  const system = useSystemName(meta.system, locale);
  const text = document.locales[locale]!;
  const page = resolvePromotionPage({
    locale, system, licence: meta.licence, source: meta.derivedFrom, promotion: document.promotion,
    listing: { title: text.title, summary: text.summary, credits: text.credits }, imageUrl,
  });
  return (
    <div className="grid items-start gap-4 p-2 lg:grid-cols-[minmax(0,1fr)_18rem] lg:p-4">
      <div role="region" aria-label={t("page")} tabIndex={0}
        className="mx-auto max-h-[85dvh] w-full min-w-0 overflow-auto overscroll-contain rounded-xl border bg-background">
        <div lang={locale} className={viewport === "phone" ? "mx-auto max-w-[392px]" : "min-w-[1000px]"}>
          <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : zh}>
            <ScenarioPromotionPage page={page} reducedMotion={reduced} />
          </NextIntlClientProvider>
        </div>
      </div>
      <aside className="space-y-5 rounded-xl border bg-card p-4 text-sm">
        <h2 className="font-semibold">{t("visible")}</h2>
        <ul className="list-disc space-y-2 ps-5">
          {page.view.metadata.image && <li>{t("cover")}</li>}
          <li>{t("copyFields")}</li>
          <li>{t("details")}</li>
          <li>{t("credit")}</li>
        </ul>
        <h2 className="font-semibold">{t("hidden")}</h2>
        <p className="text-muted-foreground">{t("private")}</p>
        {page.view.animation && <Button variant={reduced ? "default" : "outline"} aria-pressed={reduced}
          onClick={() => setReduced(value => !value)}>{t("static")}</Button>}
      </aside>
    </div>
  );
}
