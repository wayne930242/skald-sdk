"use client";

import { PanelSkeleton } from "@skald/sheet-sdk/components/skeletons/panel-skeleton";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { Dialog, DialogContent, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { systemRulesPort, type SystemRulesReader } from "@skald/sheet-sdk/modules/systems/ui/core-ports";
import { useHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { EntryList } from "./entry-list";
import { RuleBlocks } from "./rule-blocks";

/** Mounted with a fresh key per request; a late response never replaces a newer view. */
function Load<T>({ get, children }: { get: () => Promise<T>; children: (data: T) => ReactNode }) {
  const t = useTranslations("packRules");
  const [request] = useState(() => get);
  const [state, setState] = useState<{ data: T } | "error" | null>(null);
  useEffect(() => {
    let active = true;
    void request().then(data => { if (active) setState({ data }); }, () => { if (active) setState("error"); });
    return () => { active = false; };
  }, [request]);
  if (state === "error") return <p role="alert">{t("error")}</p>;
  if (state) return children(state.data);
  return (
    <div data-tab-status="loading" className="h-full min-h-24 min-w-0 flex-1">
      <PanelSkeleton label={t("loading")} />
    </div>
  );
}

type View = { kind: "contents" } | { kind: "collection"; id: string; page: number } | { kind: "search"; query: string };

function Reader({ reader }: { reader: SystemRulesReader }) {
  const t = useTranslations("packRules");
  const [view, setView] = useState<View>({ kind: "contents" });
  const [query, setQuery] = useState("");
  const [target, navigate] = useState<string | null>(null);
  const browse = (next: View) => { navigate(null); setView(next); };
  const entry = (collection: string, key: string) => navigate(`entry:${collection}/${key}`);
  const key = JSON.stringify(view);
  return <>
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (query.trim()) browse({ kind: "search", query: query.trim() }); }}>
      <input type="search" className="min-w-0 flex-1 rounded border px-2" aria-label={t("search")} placeholder={t("search")} value={query} maxLength={200} onChange={e => setQuery(e.target.value)} />
      <button disabled={!query.trim()}>{t("search")}</button>
    </form>
    {(target || view.kind !== "contents") && <button className="justify-self-start underline" onClick={() => browse({ kind: "contents" })}>{t("contents")}</button>}
    <div className={target ? "grid gap-4 sm:grid-cols-[minmax(12rem,25%)_minmax(0,1fr)]" : undefined}>
      <div className={target ? "hidden sm:block sm:max-h-[65dvh] sm:overflow-y-auto" : undefined}>
        {view.kind === "contents" && <Load key={key} get={() => Promise.all([reader.toc(), reader.collections()])}>{([sections, collections]) => <nav aria-label={t("contents")}><h3>{t("contents")}</h3><ul>
          {sections.map(s => <li className={s.parent_key ? "pl-4" : undefined} key={s.key}><button className="py-1 underline" onClick={() => navigate(s.key)}>{s.title}</button></li>)}
          {collections.map(c => <li key={`collection:${c.key}`}><button className="py-1 underline" onClick={() => browse({ kind: "collection", id: c.key, page: 0 })}>{c.title}</button></li>)}
        </ul></nav>}</Load>}
        {view.kind === "collection" && <Load key={key} get={() => reader.entries(view.id, view.page)}>{data => <EntryList {...data} page={view.page} changePage={page => setView({ ...view, page })} select={id => entry(view.id, id)} />}</Load>}
        {view.kind === "search" && <Load key={key} get={() => reader.search(view.query)}>{hits => hits.length ? <ul>{hits.map(hit => <li key={`${hit.collection}/${hit.key}`}><button className="underline" onClick={() => hit.collection ? entry(hit.collection, hit.key) : navigate(hit.key)}>{hit.title}</button><p>{hit.snippet}</p></li>)}</ul> : <p>{t("empty")}</p>}</Load>}
      </div>
      {target && <div className="min-w-0 sm:max-h-[65dvh] sm:overflow-y-auto"><Load key={target} get={() => {
        if (!target.startsWith("entry:")) return reader.section(target);
        const [collection, id] = target.slice(6).split("/");
        return reader.entry(collection, id);
      }}>{doc => <article><h2 className="mb-2 text-xl font-semibold">{doc.title}</h2>{doc.summary && <p>{doc.summary}</p>}<RuleBlocks blocks={doc.blocks} navigate={navigate} /></article>}</Load></div>}
    </div>
  </>;
}

export function SystemRulesDialog({ systemId, open, onOpenChange }: { systemId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("packRules");
  const read = useHostPort(systemRulesPort);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent size="reading" aria-describedby={undefined} className="[&_article]:max-w-[75ch]">
    <DialogTitle>{t("title")}</DialogTitle>
    {open && (read ? <Load key={systemId} get={() => read(systemId)}>{reader => <Reader reader={reader} />}</Load> : <p>{t("error")}</p>)}
  </DialogContent></Dialog>;
}
