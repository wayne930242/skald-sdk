"use client";

import { Button } from "@skald/sheet-sdk/components/ui/button";
import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { withFateRuleNames } from "../../domain/custom";
import { loadFatePresetCatalog, loadFatePresetLabels, resolveFateRules } from "../../domain/presets";
import { useFatePlay } from "../play/play-context";
import { readFateSheetPreset } from "./sheet-state";

type Feature = "harm" | "presets";
type Locale = "en" | "zh-TW";

function loadMessages(feature: Feature, locale: Locale) {
  if (feature === "harm") return locale === "zh-TW"
    ? import("@skald/system-fate/data/fate-condensed/messages/v2-harm/zh-TW.json")
    : import("@skald/system-fate/data/fate-condensed/messages/v2-harm/en.json");
  return locale === "zh-TW"
    ? import("@skald/system-fate/data/fate-condensed/messages/v2-presets/zh-TW.json")
    : import("@skald/system-fate/data/fate-condensed/messages/v2-presets/en.json");
}

async function loadFeature(feature: Feature, locale: Locale) {
  const [catalog, labels, messages] = await Promise.all([loadFatePresetCatalog(), loadFatePresetLabels(locale), loadMessages(feature, locale)]);
  return { catalog, labels, messages: messages.default };
}

export type FateFeatureResources = Pick<Awaited<ReturnType<typeof loadFeature>>, "catalog" | "labels">;

export function FateFeatureScope({ feature, children }: { feature: Feature; children: (resources: FateFeatureResources) => ReactNode }) {
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const t = useTranslations();
  const [attempt, setAttempt] = useState(0);
  const key = `${feature}:${locale}:${attempt}`;
  const [result, setResult] = useState<{ key: string; content: Awaited<ReturnType<typeof loadFeature>> | null }>();
  // The feature's labels join the surrounding ones (the shared `characters.derived` included).
  const outer = useMessages();
  const own = result?.key === key ? result.content?.messages : undefined;
  const messages = useMemo(() => ({ ...outer, ...own }), [outer, own]);
  // The card's custom definitions name their own skills, conditions and tiers (ADR 0031).
  const { data } = useFatePlay();
  const content = result?.key === key ? result.content : null;
  const resources = useMemo(() => content && {
    catalog: content.catalog,
    labels: withFateRuleNames(content.labels, resolveFateRules(content.catalog, readFateSheetPreset(data)).rules),
  }, [content, data]);
  useEffect(() => {
    let live = true;
    loadFeature(feature, locale).then(
      content => { if (live) setResult({ key, content }); },
      () => { if (live) setResult({ key, content: null }); },
    );
    return () => { live = false; };
  }, [feature, key, locale]);
  if (result?.key !== key) return <InlinePending showLabel className="text-sm text-muted-foreground" label={t("common.loading")} />;
  if (!resources) return <div role="alert">{t("common.error")} <Button type="button" variant="outline" onClick={() => setAttempt(n => n + 1)}>{t("errorPages.error.retry")}</Button></div>;
  return <NextIntlClientProvider locale={locale} messages={messages}>{children(resources)}</NextIntlClientProvider>;
}