/**
 * 「GM 的自製內容」 for a caller without the setup page (an agent, ADR 0016 §after-save): the share the
 * picker's after-save hook sends (`use-gm-homebrew-share.ts`), loaded the same way through the
 * same ports and decided by the same `shareAction`. Pure: no React, Next, Supabase or environment.
 */
import type { HostPortReader, TableSetupAfterSaveStep, TableSetupStepResult } from "@skald/sheet-sdk/modules/systems";
import { TABLE_HOMEBREW_LIMITS } from "../homebrew/domain/share";
import type { HomebrewItemRecord, HomebrewPackRecord } from "../homebrew/domain/types";
import { dndHomebrewStorePort, type DndHomebrewStore, type HomebrewOwner } from "../homebrew/store-port";
import { dndTableHomebrewPort, type DndTableHomebrew, type TableShareErrorCode } from "../homebrew/table-share-port";
import { baselineOf, draftFromShare, isPickableKind, ownShare, shareAction, viewShare, type ShareSnapshot } from "./gm-homebrew-model";
import { allowsGmHomebrew, GM_HOMEBREW } from "./sources";

/** What the picker loads: who is signed in, their packs and rows of the System, and the table's shares. */
export interface ShareLoad {
  account: HomebrewOwner;
  packs: HomebrewPackRecord[];
  snapshot: ShareSnapshot;
}

export type ShareLoadResult = { ok: true; value: ShareLoad } | { ok: false; error: string };

/** Loads what the picker shows: an account's own rows (a guest has none to share) and the table's shares. */
export async function loadShareSnapshot(
  store: Pick<DndHomebrewStore, "owner" | "listPacks" | "listItems">,
  port: Pick<DndTableHomebrew, "listShares">,
  tableId: string,
): Promise<ShareLoadResult> {
  const account = await store.owner();
  let packs: HomebrewPackRecord[] = [];
  const rows: HomebrewItemRecord[] = [];
  if (account === "account") {
    const listed = await store.listPacks();
    if (!listed.ok) return { ok: false, error: listed.error };
    packs = listed.value;
    for (const pack of packs) {
      const items = await store.listItems(pack.id);
      if (!items.ok) return { ok: false, error: items.error };
      rows.push(...items.value);
    }
  }
  const shares = await port.listShares(tableId);
  if (!shares.ok) return { ok: false, error: shares.error };
  return { ok: true, value: { account, packs, snapshot: { rows, list: shares.value } } };
}

const ERRORS: Readonly<Record<TableShareErrorCode, string>> = {
  signIn: "No account is signed in",
  guest: "A guest account cannot bring homebrew to a table",
  forbidden: "Only the table owner and approved GM assistants bring homebrew, and only the owner removes someone else's",
  setupMissing: "The table has no saved setup yet",
  notFound: "The table no longer exists",
  conflict: "Your share on this table changed meanwhile; read this step again and run it again",
  invalid: "An entry cannot be shared (deleted, of another System, or clashing with an identical entry)",
  limitItems: `Too many entries for one table (${TABLE_HOMEBREW_LIMITS.items} across every sharer)`,
  limitBytes: `Too much text for one table (${TABLE_HOMEBREW_LIMITS.bytes} bytes across every sharer)`,
  network: "The table's homebrew could not be reached now; try again",
};

const message = (code: string) => (Object.hasOwn(ERRORS, code) ? ERRORS[code as TableShareErrorCode] : `Homebrew could not be read (${code})`);
const fail = (text: string): TableSetupStepResult => ({ ok: false, message: text });
const nameOf = (row: HomebrewItemRecord | undefined) => (row ? row.payload.entry?.name || row.key : undefined);

interface StepInput {
  entries?: string[];
  refresh?: boolean;
}

/** The step's input, or why it is not one. */
function parseInput(raw: unknown): StepInput | string {
  if (raw === null || raw === undefined) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) return "The input is an object: { entries?, refresh? }";
  const { entries, refresh, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length) return `Unknown input ${Object.keys(rest).join(", ")}; it takes entries and refresh`;
  if (entries !== undefined && (!Array.isArray(entries) || entries.length > TABLE_HOMEBREW_LIMITS.items || !entries.every((id) => typeof id === "string"))) {
    return `entries is a list of at most ${TABLE_HOMEBREW_LIMITS.items} entry ids`;
  }
  if (refresh !== undefined && typeof refresh !== "boolean") return "refresh is true or false";
  return { ...(entries ? { entries: entries as string[] } : {}), ...(refresh !== undefined ? { refresh } : {}) };
}

/** `runNow`'s input: the sharers whose shares to remove, or why it is not one. */
function parseRemove(raw: unknown): string[] | string {
  const usage = "The input is { remove: sharedBy ids from this step's others }";
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return usage;
  const { remove, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length) return `Unknown input ${Object.keys(rest).join(", ")}; it takes remove`;
  if (!Array.isArray(remove) || !remove.length || remove.length > 50 || !remove.every((id) => typeof id === "string")) return usage;
  return [...new Set(remove as string[])];
}

/** The homebrew store and the table's shares, or null when the host lacks either. */
function ports(port: HostPortReader) {
  const store = port(dndHomebrewStorePort);
  const table = port(dndTableHomebrewPort);
  return store && table ? { store, table } : null;
}

/** The share and the table as the picker shows them. */
function describe({ account, packs, snapshot }: ShareLoad) {
  const view = viewShare(snapshot, draftFromShare(snapshot), baselineOf(snapshot));
  const picked = new Set(draftFromShare(snapshot).picked);
  const packName = new Map(packs.map((pack) => [pack.id, pack.name]));
  const own = ownShare(snapshot.list);
  return {
    account,
    entries: snapshot.rows.filter((row) => isPickableKind(row.kind)).map((row) => ({
      id: row.id,
      kind: row.kind,
      key: row.key,
      name: nameOf(row),
      ...(row.payload.zhTW?.name ? { nameZh: row.payload.zhTW.name } : {}),
      pack: packName.get(row.packUuid) ?? null,
      picked: picked.has(row.id),
      ...(view.status.has(row.id) ? { onTable: view.status.get(row.id) } : {}),
    })),
    share: own ? { revision: own.revision, items: own.itemCount, bytes: own.payloadBytes } : null,
    deletedSources: view.deleted.map((item) => ({ kind: item.kind, key: item.key, name: item.name })),
    others: snapshot.list.shares.filter((share) => share !== own).map((share) => ({
      sharedBy: share.sharedBy, name: share.sharerName, isOwner: share.isOwner, items: share.itemCount, bytes: share.payloadBytes,
    })),
    table: { items: view.limits.items, bytes: view.limits.bytes, maxItems: TABLE_HOMEBREW_LIMITS.items, maxBytes: TABLE_HOMEBREW_LIMITS.bytes },
  };
}

export const gmHomebrewStep: TableSetupAfterSaveStep = {
  id: "gmHomebrew",
  description:
    `「GM 的自製內容」: copies of your own D&D homebrew entries on this table, which players' sheets and wizard read while config.sources includes "${GM_HOMEBREW}". ` +
    "Read it for your entries (id, kind, name, picked: on the table now, onTable: current, newer when its source changed since, or deleted), your share, the other sharers' and the table's totals against its limits. " +
    "Run it with { entries?: entry ids, refresh?: boolean }: entries replaces the pick (omitted keeps it); a class brings its class features, a subclass its features and homebrew parent class, a background its homebrew origin feat. " +
    "The table copies each entry at its current revision when the pick changed or refresh is true (refresh also drops entries whose source you deleted); otherwise it keeps its copies. " +
    `When the saved sources leave out "${GM_HOMEBREW}", the run removes your share instead, and as the owner every sharer's. ` +
    "As the table owner, remove another sharer's share at once, without a save, by running it now with { remove: sharedBy ids from others }.",
  ports: [dndHomebrewStorePort, dndTableHomebrewPort],

  async read({ tableId, port }) {
    const bound = ports(port);
    if (!bound) return fail("This host cannot reach homebrew");
    const loaded = await loadShareSnapshot(bound.store, bound.table, tableId);
    return loaded.ok ? { ok: true, value: describe(loaded.value) } : fail(message(loaded.error));
  },

  async runNow(raw, { tableId, port }) {
    const sharers = parseRemove(raw);
    if (typeof sharers === "string") return fail(sharers);
    const bound = ports(port);
    if (!bound) return fail("This host cannot reach homebrew");
    const listed = await bound.table.listShares(tableId);
    if (!listed.ok) return fail(message(listed.error));
    // As the picker's remove button: only the owner sees it, on every share but their own.
    const { viewerId, ownerId, shares } = listed.value;
    if (viewerId !== ownerId) return fail(ERRORS.forbidden);
    const others = new Set(shares.filter((share) => share.sharedBy !== viewerId).map((share) => share.sharedBy));
    const unknown = sharers.filter((id) => !others.has(id));
    if (unknown.length) return fail(`Not another sharer's share on this table (read this step's others): ${unknown.join(", ")}`);
    const removed: string[] = [];
    const failed: string[] = [];
    for (const sharer of sharers) {
      const result = await bound.table.removeShare(tableId, sharer);
      if (result.ok) removed.push(sharer);
      else failed.push(`${sharer}: ${message(result.error)}`);
    }
    return failed.length
      ? fail(`Some shares were not removed:\n${failed.join("\n")}${removed.length ? `\nRemoved: ${removed.join(", ")}` : ""}`)
      : { ok: true, value: { action: "removed", sharers: removed } };
  },

  async run(raw, { tableId, port, config }) {
    const input = parseInput(raw);
    if (typeof input === "string") return fail(input);
    const bound = ports(port);
    if (!bound) return fail("This host cannot reach homebrew");
    const loaded = await loadShareSnapshot(bound.store, bound.table, tableId);
    if (!loaded.ok) return fail(message(loaded.error));
    const { snapshot } = loaded.value;
    const byId = new Map(snapshot.rows.map((row) => [row.id, row]));
    const unknown = (input.entries ?? []).filter((id) => !byId.has(id) || !isPickableKind(byId.get(id)!.kind));
    if (unknown.length) return fail(`Not entries you can pick (read this step): ${unknown.join(", ")}`);
    const draft = { picked: input.entries ?? draftFromShare(snapshot).picked, refresh: input.refresh === true, removeDeleted: input.refresh === true };
    const action = shareAction(snapshot, draft, baselineOf(snapshot), allowsGmHomebrew(config.sources));
    switch (action.kind) {
      case "none":
        return { ok: true, value: { action: "none" } };
      case "blocked":
        return fail(`${ERRORS[action.over === "items" ? "limitItems" : "limitBytes"]}; nothing was sent`);
      case "duplicate":
        return fail(`"${nameOf(byId.get(action.first))}" and "${nameOf(byId.get(action.second))}" are the same entry (same kind and id, from different packs); a table takes only one`);
      case "remove": {
        const failed: string[] = [];
        for (const sharer of action.sharers) {
          const removed = await bound.table.removeShare(tableId, sharer);
          if (!removed.ok) failed.push(`${sharer}: ${message(removed.error)}`);
        }
        return failed.length ? fail(`Some shares were not removed:\n${failed.join("\n")}`) : { ok: true, value: { action: "removed", sharers: action.sharers } };
      }
      case "share": {
        const shared = await bound.table.share(tableId, action.ids, action.expectedRevision);
        if (!shared.ok) {
          const refused = shared.error === "invalid" ? nameOf(byId.get(shared.detail ?? "")) : undefined;
          return fail(refused ? `"${refused}" cannot be shared (deleted, of another System, or clashing with an identical entry)` : message(shared.error));
        }
        const closure = viewShare(snapshot, draft, baselineOf(snapshot)).closure;
        return {
          ok: true,
          value: {
            action: "shared",
            revision: shared.value?.revision ?? null,
            entries: action.ids.length,
            added: closure.added.map(({ id, reason }) => ({ id, name: nameOf(byId.get(id)), reason })),
            leftOut: closure.links.map(({ from, to }) => ({ from: nameOf(byId.get(from)), names: nameOf(byId.get(to)), id: to })),
          },
        };
      }
    }
  },
};
