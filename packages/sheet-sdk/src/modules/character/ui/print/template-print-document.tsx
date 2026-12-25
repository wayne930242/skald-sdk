"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useSystemOptional } from "@skald/sheet-sdk/components/providers/system-provider";
import { TemplateRenderer } from "@skald/sheet-sdk/modules/character/ui/renderer";
import { ClientSystemIntlProvider } from "@skald/sheet-sdk/components/providers/client-system-intl-provider";
import { usesGameIcons } from "@skald/sheet-sdk/lib/game-icons/usage";
import { PrintHygieneProvider } from "./print-hygiene-rules";
import { PrintSheet } from "./kit/print-sheet";
import { PrintFlow } from "./kit/print-flow";
import { PrintAttribution } from "./kit/print-attribution";
import { PrintNotices } from "./kit/print-notices";
import { usePrintReady } from "./kit/ready";
import { UnresolvedExportNotice, type SystemExportNotice } from "@skald/sheet-sdk/modules/systems/domain/system-plugin";
import { useSystemPluginUi } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-provider";
import type { PrintDocumentProps } from "@skald/sheet-sdk/modules/systems/ui/system-print";
import en from "./messages/en.json";
import zhTW from "./messages/zh-TW.json";

// Print writes nothing: the renderer gets callbacks that drop every edit, and the pages are inert.
const ignore = () => {};

/**
 * The template's pages at their print size, as the sheet's former 「列印版面預覽」 rendered them:
 * the same props, with every write callback a no-op.
 */
export function TemplatePrintDocument({
  characterId,
  data,
  schema,
  template,
  formulaRuntime,
  editable,
  setupMode,
  handlers,
  optionSources,
}: PrintDocumentProps) {
  return (
    <TemplateRenderer
      characterId={characterId}
      schema={schema}
      template={template}
      data={data}
      onChange={ignore}
      setData={ignore}
      handlers={handlers}
      optionSources={optionSources}
      editable={editable}
      setupMode={setupMode}
      viewMode="print"
      onOpenPanel={ignore}
      formulaRuntime={formulaRuntime}
      onSetDerivedOverride={editable ? ignore : undefined}
      onRefreshDerivedOverride={editable ? ignore : undefined}
    />
  );
}

/** game-icons' CC BY 3.0 notice, once at the end of the print, for a template that uses them. */
function GameIconsAttribution({ locale }: { locale: string }) {
  return (
    <ClientSystemIntlProvider systemMessages={locale === "zh-TW" ? zhTW : en}>
      <GameIconsNotice />
    </ClientSystemIntlProvider>
  );
}

function GameIconsNotice() {
  const t = useTranslations("sheetPrint");
  return <PrintAttribution>{t("gameIcons")}</PrintAttribution>;
}

type NoticesState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "ready"; notices: readonly SystemExportNotice[] }
  | { status: "missing" | "failed" };

/**
 * The book notices of the sheet's System for this character (`SystemPlugin.loadExportNotices`), as
 * an export carries them: a System that declares them (its books' licence notices) prints them in the content of
 * every print, a template fork's generic print included. None for a System without them.
 */
function useSystemNotices(data: Record<string, unknown>): NoticesState {
  const slug = useSystemOptional()?.config.id;
  const { getSystemExportNotices } = useSystemPluginUi();
  const load = slug ? getSystemExportNotices(slug) : undefined;
  const [state, setState] = useState<{ data: Record<string, unknown>; load: unknown; value: NoticesState } | null>(null);
  useEffect(() => {
    if (!load) return;
    let live = true;
    load(data).then(
      (notices) => live && setState({ data, load, value: { status: "ready", notices } }),
      (error: unknown) => live && setState({ data, load, value: { status: error instanceof UnresolvedExportNotice ? "missing" : "failed" } }),
    );
    return () => {
      live = false;
    };
  }, [data, load]);
  if (!load) return { status: "none" };
  return state && state.data === data && state.load === load ? state.value : { status: "loading" };
}

/** The notices at the end of the print, and the preview told it may print only once they are in. */
function SystemNotices({ data, locale, onReadyChange }: Pick<PrintDocumentProps, "data" | "locale" | "onReadyChange">) {
  const notices = useSystemNotices(data);
  return (
    <ClientSystemIntlProvider systemMessages={locale === "zh-TW" ? zhTW : en}>
      <NoticesBody notices={notices} onReadyChange={onReadyChange} />
    </ClientSystemIntlProvider>
  );
}

function NoticesBody({ notices, onReadyChange }: { notices: NoticesState; onReadyChange: PrintDocumentProps["onReadyChange"] }) {
  const t = useTranslations("sheetPrint");
  const status = notices.status === "loading" ? t("noticesLoading")
    : notices.status === "missing" ? t("noticesMissing")
      : notices.status === "failed" ? t("noticesFailed") : undefined;
  usePrintReady(onReadyChange, [{ ready: status === undefined, status }]);
  return notices.status === "ready" ? <PrintNotices notices={notices.notices} /> : null;
}

/**
 * Generic print for every System without its own: empty fields are omitted unless the blanks are
 * kept. The template pages flow on the print kit: the skald.tw footer on every sheet and its band
 * kept free (a long template may take one more sheet for it, boss decision D5). A System that
 * declares book notices has them printed after the pages; 列印 waits for them.
 */
export function GenericPrintDocument(props: PrintDocumentProps) {
  const gameIcons = useMemo(() => usesGameIcons(props.schema), [props.schema]);
  return (
    <PrintSheet paper={props.paper} blanks={props.blanks}>
      {/* the template pages draw their own boxes on screen */}
      <PrintFlow paper={props.paper} paperOnScreen={false}>
        <PrintHygieneProvider omitEmpty={!props.blanks}>
          <TemplatePrintDocument {...props} />
        </PrintHygieneProvider>
        {gameIcons && <GameIconsAttribution locale={props.locale} />}
        <SystemNotices data={props.data} locale={props.locale} onReadyChange={props.onReadyChange} />
      </PrintFlow>
    </PrintSheet>
  );
}
