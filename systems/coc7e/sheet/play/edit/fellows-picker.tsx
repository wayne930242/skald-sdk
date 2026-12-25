"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCw, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { useOptionalHostPort } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { cocFellowsPort, type FellowCandidate, type FellowSource } from "../../host-ports";
import { useCocPlay } from "../play-context";
import { EditorShell } from "./editor-shell";

type FellowRow = Record<string, unknown> & { id: string };

type SourceState =
  | { status: "idle" | "loading" }
  | { status: "ready"; source: FellowSource }
  | { status: "failed" };

type Settled = { key: string } & ({ status: "ready"; source: FellowSource } | { status: "failed" });

/** The card's tables and their characters, read once the fellows card shows in edit mode. */
function useFellowSource(characterId: string | null): { state: SourceState; retry: () => void } {
  const fellows = useOptionalHostPort(cocFellowsPort);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = fellows && characterId ? `${characterId}:${attempt}` : null;
  useEffect(() => {
    if (!fellows || !characterId || !key) return;
    let live = true;
    fellows.load(characterId).then(
      (source) => live && setSettled({ key, status: "ready", source }),
      () => live && setSettled({ key, status: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [fellows, characterId, key]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  // a result read for another card or an earlier attempt is not this one's
  const state: SourceState = !key ? { status: "idle" } : settled?.key === key ? settled : { status: "loading" };
  return { state, retry };
}

function useFellowRows() {
  const { data, schema, update } = useCocPlay();
  const field = schema.fields.fellowInvestigators as { maxItems?: number; idPrefix?: string } | undefined;
  const rows = (Array.isArray(data.fellowInvestigators) ? data.fellowInvestigators : []) as FellowRow[];
  return { rows, maxItems: field?.maxItems ?? 6, idPrefix: field?.idPrefix ?? "fellow", update };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The card's cloud id, from the RollProvider every sheet host mounts with the card it rolls as
 * (the sheet page always; a table seat for the card's owner and the GMs). Read here rather than
 * passed through the sheet adapter, so the shared runtime and the CoC first load stay as they are;
 * another member editing a card (the all_members preset) gets no id and keeps the custom entry.
 */
function useCardCloudId(): string | null {
  const id = useRollOptional()?.characterId;
  return id && UUID.test(id) ? id : null;
}

/**
 * 從同桌角色挑選 beside the fellows entry: shown for a card that plays at a table, never for a
 * standalone or local card, which keep the custom entry only.
 */
export function FellowsPickerButton() {
  const t = useTranslations("cocPlay.editor.fellowsPicker");
  const { editable } = useCocPlay();
  const characterId = useCardCloudId();
  const { state, retry } = useFellowSource(editable ? characterId : null);
  const [open, setOpen] = useState(false);
  if (state.status === "failed") {
    return (
      <span className="flex items-center gap-1 text-sm text-muted-foreground" role="status">
        {t("failed")}
        <Button type="button" variant="ghost" className="min-h-11" onClick={retry}>
          <RotateCw className="size-4" aria-hidden="true" />
          {t("retry")}
        </Button>
      </span>
    );
  }
  if (state.status !== "ready" || state.source.tables.length === 0) return null;
  return (
    <>
      <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={() => setOpen(true)} data-coc-fellows-picker-open>
        <Users className="size-4" aria-hidden="true" />
        {t("open")}
      </Button>
      {open && <FellowsPickerDialog source={state.source} onClose={() => setOpen(false)} />}
    </>
  );
}

function newRowId(prefix: string): string {
  const suffix = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${suffix}`;
}

/** A fellow row as the list field holds it, plus the character it was picked from. */
export function fellowFromCandidate(candidate: FellowCandidate, id: string): FellowRow {
  return { id, name: candidate.name, player: candidate.player, notes: "", characterId: candidate.characterId };
}

function FellowsPickerDialog({ source, onClose }: { source: FellowSource; onClose: () => void }) {
  const t = useTranslations("cocPlay.editor.fellowsPicker");
  const { rows, maxItems, idPrefix, update } = useFellowRows();
  const [picked, setPicked] = useState<readonly string[]>([]);
  const added = useMemo(() => new Set(rows.flatMap((row) => (typeof row.characterId === "string" ? [row.characterId] : []))), [rows]);
  const remaining = Math.max(0, maxItems - rows.length);
  const grouped = source.tables.length > 1;
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  const add = () => {
    const chosen = source.candidates.filter((candidate) => picked.includes(candidate.characterId));
    update((previous) => {
      const current = (Array.isArray(previous.fellowInvestigators) ? previous.fellowInvestigators : []) as FellowRow[];
      const known = new Set(current.map((row) => row.characterId));
      const next = chosen.filter((candidate) => !known.has(candidate.characterId)).map((candidate) => fellowFromCandidate(candidate, newRowId(idPrefix)));
      return { ...previous, fellowInvestigators: toPlainJson([...current, ...next].slice(0, maxItems)) };
    });
    onClose();
  };
  return (
    <EditorShell
      reading
      name="fellows-picker"
      title={t("title")}
      description={t("hint")}
      onClose={onClose}
      onSave={add}
      saveDisabled={picked.length === 0}
      saveLabel={picked.length === 0 ? t("pickSome") : t("add", { count: picked.length })}
    >
      <p className={cn("text-sm", remaining === 0 ? "text-destructive" : "text-muted-foreground")} role="status">
        {remaining === 0 ? t("full", { max: maxItems }) : t("remaining", { count: remaining - picked.length })}
      </p>
      {source.tables.map((table) => {
        const candidates = source.candidates.filter((candidate) => candidate.tableId === table.id);
        return (
          <section key={table.id} aria-label={grouped ? table.name : t("list")} className="space-y-1">
            {grouped && <h3 className="text-sm font-semibold text-muted-foreground">{table.name}</h3>}
            <ul className="divide-y divide-border/60 rounded-xl border border-border">
              {candidates.map((candidate) => {
                const already = added.has(candidate.characterId);
                const checked = already || picked.includes(candidate.characterId);
                const blocked = !checked && picked.length >= remaining;
                const id = `coc-fellow-${candidate.characterId}`;
                return (
                  <li key={candidate.characterId}>
                    <label htmlFor={id} className={cn("flex min-h-12 items-center gap-3 px-3 py-1.5", already || blocked ? "text-muted-foreground" : "cursor-pointer hover:bg-muted/50")} data-coc-fellow-option={candidate.characterId}>
                      <input
                        id={id}
                        type="checkbox"
                        className="size-5 shrink-0 accent-primary"
                        checked={checked}
                        disabled={already || blocked}
                        onChange={() => toggle(candidate.characterId)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{candidate.name}</span>
                        {candidate.player && <span className="block truncate text-xs text-muted-foreground">{t("player", { name: candidate.player })}</span>}
                      </span>
                      {already && <span className="shrink-0 text-xs">{t("added")}</span>}
                    </label>
                  </li>
                );
              })}
              {candidates.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">{t("empty")}</li>}
            </ul>
          </section>
        );
      })}
    </EditorShell>
  );
}
