"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Textarea } from "@skald/sheet-sdk/components/ui/textarea";
import type { FeedbackEntry } from "./feedback-log";

const POLL_MS = 1500;
const QUOTE_MAX = 1000;

interface Picked {
  quote: string;
  place?: string;
}

/** The words selected in `area`, with the nearest id an author wrote. Radix makes ids of its own. */
function pickedIn(area: HTMLElement | null): Picked | null {
  const selection = getSelection();
  const quote = selection?.toString().trim().slice(0, QUOTE_MAX);
  const node = selection?.anchorNode;
  if (!quote || !node || !area?.contains(node)) return null;
  for (let el = node instanceof Element ? node : node.parentElement; el && el !== area; el = el.parentElement) {
    if (el.id && !/^radix|[:«_]/.test(el.id)) return { quote, place: el.id };
  }
  return { quote };
}

export interface AgentChatProps {
  /** What the page shows, as an agent finds it: `scenarios/drafts/last-ferry`. */
  about: string;
  compiled?: boolean;
  /** Where a selection goes along with the next message. */
  area: React.RefObject<HTMLElement | null>;
  /** A folder of the author's own, where an agent may write first: its answers are looked for before the chat is opened. */
  own?: boolean;
}

/**
 * The author's side of the conversation with the agent that edits their files. Beside an example it
 * asks the server for nothing before it is first opened. The other side is `bun run feedback`.
 */
export function AgentChat({ about, compiled, area, own = false }: AgentChatProps) {
  const t = useTranslations("previewer.chat");
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const started = opened || own;
  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [read, setRead] = useState(0);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  const total = useRef(0);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const ask = async (say?: object) => {
    const response = await fetch("/api/feedback", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seen: total.current, say }),
    });
    if (!response.ok) throw new Error(String(response.status));
    if (response.status === 204) return;
    const news = await response.json() as { total: number; entries: FeedbackEntry[] };
    total.current = news.total;
    setEntries(news.entries);
  };
  const latest = useRef(ask);
  useEffect(() => { latest.current = ask; });

  useEffect(() => {
    if (!started) return;
    let ended = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      // A server that is down shows when the author sends; until then there is nothing to say.
      await latest.current().catch(() => {});
      if (!ended) timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => { ended = true; clearTimeout(timer); };
  }, [started]);

  useEffect(() => {
    const note = () => {
      const next = pickedIn(area.current);
      if (next) setPicked(next);
    };
    document.addEventListener("pointerup", note);
    document.addEventListener("keyup", note);
    return () => {
      document.removeEventListener("pointerup", note);
      document.removeEventListener("keyup", note);
    };
  }, [area]);

  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, entries]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || state === "sending") return;
    setState("sending");
    // Cleared at once, so that what the author types meanwhile is not.
    setDraft("");
    setPicked(null);
    try {
      await ask({ text, about, compiled, ...picked });
      setState("idle");
    } catch {
      setDraft((typed) => typed ? `${text}\n${typed}` : text);
      setPicked((next) => next ?? picked);
      setState("failed");
    }
    input.current?.focus();
  };

  const replies = entries.filter(({ from }) => from === "agent").length;
  const toggle = (next: boolean) => {
    setOpened(true);
    setOpen(next);
    setRead(replies);
  };
  if (!open) {
    const unread = replies - read;
    return (
      <Button className="fixed end-4 bottom-4 z-40 shadow-lg" onClick={() => toggle(true)}>
        {unread > 0 ? t("unread", { count: unread }) : t("open")}
      </Button>
    );
  }
  return (
    <section aria-label={t("title")} className="fixed end-4 bottom-4 z-40 flex max-h-[min(36rem,80dvh)] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-card border bg-card shadow-lg">
      <header className="flex items-center gap-2 border-b py-2 ps-4 pe-2">
        <h2 className="flex-1 font-semibold">{t("title")}</h2>
        <Button size="icon" variant="ghost" aria-label={t("close")} onClick={() => toggle(false)}><span aria-hidden>×</span></Button>
      </header>
      <ol ref={list} role="log" aria-label={t("messages")} className="min-h-24 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
        {entries.length === 0 && <li className="text-muted-foreground">{t("empty")}</li>}
        {entries.map(({ id, from, text, quote, about: page }) => (
          <li key={id} className={from === "author" ? "ms-8 rounded-md bg-muted p-3" : "me-8 rounded-md border p-3"}>
            <p className="font-semibold">{t(from)}</p>
            {/* One conversation serves every folder, as one agent does. */}
            {page && page !== about && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{page}</p>}
            {quote && <blockquote className="my-1 line-clamp-3 border-s-2 ps-2 text-muted-foreground">{quote}</blockquote>}
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="space-y-2 border-t p-3">
        {picked && (
          <div className="flex items-start gap-2 text-sm">
            <blockquote className="line-clamp-2 min-w-0 flex-1 border-s-2 ps-2 text-muted-foreground">{picked.quote}</blockquote>
            <Button type="button" size="icon" variant="ghost" aria-label={t("dropQuote")} onClick={() => setPicked(null)}><span aria-hidden>×</span></Button>
          </div>
        )}
        <Textarea ref={input} autoFocus rows={3} maxLength={4000} value={draft} aria-label={t("message")} placeholder={t("placeholder")}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send(); }} />
        {state === "failed" && <p role="alert" className="text-sm text-destructive">{t("failed")}</p>}
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">{t("kept")}</p>
          <Button type="submit" size="sm" disabled={!draft.trim() || state === "sending"}>{t("send")}</Button>
        </div>
      </form>
    </section>
  );
}
