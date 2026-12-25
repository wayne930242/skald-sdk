import { describe, expect, it, vi } from "vitest";
import { bindHostPort, hostPortReader, TABLE_SETUP_SCHEMA, type HostPortReader, type TableSetupConfig } from "@skald/sheet-sdk/modules/systems";
import type { HomebrewItemKind, HomebrewItemRecord, HomebrewPackRecord, HomebrewPayload } from "../../homebrew/domain/types";
import { dndHomebrewStorePort, type DndHomebrewStore, type HomebrewOwner } from "../../homebrew/store-port";
import { dndTableHomebrewPort, type DndTableHomebrew, type TableShare, type TableShareItem } from "../../homebrew/table-share-port";
import { gmHomebrewStep } from "../gm-homebrew-step";
import { GM_HOMEBREW, SRD } from "../sources";

// 「GM 的自製內容」 for an agent: the picker's load and the after-save hook's share, through the ports.

const TABLE = "table-1";
const ME = "gm";

function row(id: string, kind: HomebrewItemKind, key: string, meta: Record<string, unknown> = {}, revision = 1): HomebrewItemRecord {
  return {
    id, packUuid: "pack", kind, key, revision, bytes: 100, updatedAt: "2026-12-01",
    payload: { entry: { kind, id: key, name: `${key}!`, source: "homebrew", entries: [], meta } } as unknown as HomebrewPayload,
  };
}

const PACK = { id: "pack", packId: "mine", name: "My homebrew" } as HomebrewPackRecord;
const ROWS = [row("spell", "spell", "ember", {}, 2), row("class", "class", "lamp"), row("cf", "classFeature", "lamp/flare-l1")];
const copy = (source: string, revision = 1): TableShareItem => ({
  id: `copy-${source}`, kind: "spell", key: source, name: source, sourceItemId: source, sourcePackId: "pack", sourceRevision: revision,
});
const share = (sharedBy: string, items: TableShareItem[], revision = 4): TableShare => ({
  sharedBy, revision, itemCount: items.length, payloadBytes: items.length * 100, createdAt: "2026-11-01", updatedAt: "2026-11-01",
  sharerName: sharedBy, isOwner: sharedBy === ME, items,
});

function host({ owner = "account" as HomebrewOwner, shares = [share(ME, [copy("spell")])], ownerId = ME } = {}) {
  const store = {
    owner: vi.fn(async () => owner),
    listPacks: vi.fn(async () => ({ ok: true as const, value: [PACK] })),
    listItems: vi.fn(async () => ({ ok: true as const, value: ROWS })),
  } as unknown as DndHomebrewStore;
  const table: DndTableHomebrew = {
    listShares: vi.fn(async () => ({ ok: true as const, value: { viewerId: ME, ownerId, shares } })),
    share: vi.fn(async () => ({ ok: true as const, value: { sharedBy: ME, revision: 9, itemCount: 0, payloadBytes: 0, createdAt: "", updatedAt: "" } })),
    removeShare: vi.fn(async () => ({ ok: true as const, value: true })),
  };
  const port: HostPortReader = hostPortReader([bindHostPort(dndHomebrewStorePort, store), bindHostPort(dndTableHomebrewPort, table)]);
  return { table, port };
}

const config = (sources: string[]): TableSetupConfig => ({ schema: TABLE_SETUP_SCHEMA, sources });
const run = (input: unknown, port: HostPortReader, sources = [SRD, GM_HOMEBREW]) =>
  gmHomebrewStep.run(input, { tableId: TABLE, locale: "en", port, config: config(sources) });

describe("the GM homebrew after-save step", () => {
  it("reads the viewer's pickable entries, what the table holds of them, and the table's totals", async () => {
    const read = await gmHomebrewStep.read({ tableId: TABLE, locale: "en", port: host().port });
    expect(read).toEqual({
      ok: true,
      value: {
        account: "account",
        entries: [
          { id: "spell", kind: "spell", key: "ember", name: "ember!", pack: "My homebrew", picked: true, onTable: "newer" },
          { id: "class", kind: "class", key: "lamp", name: "lamp!", pack: "My homebrew", picked: false },
        ],
        share: { revision: 4, items: 1, bytes: 100 },
        deletedSources: [],
        others: [],
        table: { items: 1, bytes: 100, maxItems: 300, maxBytes: 1_048_576 },
      },
    });
  });

  it("sends a changed pick with its companions at the share's revision, as the hook does", async () => {
    const { table, port } = host();
    const result = await run({ entries: ["spell", "class"] }, port);
    expect(table.share).toHaveBeenCalledWith(TABLE, ["spell", "class", "cf"], 4);
    expect(result).toMatchObject({ ok: true, value: { action: "shared", revision: 9, entries: 3, added: [{ id: "cf", reason: "classFeature" }] } });
  });

  it("sends nothing for an unchanged pick unless refresh asks to copy again", async () => {
    const { table, port } = host();
    expect(await run({}, port)).toEqual({ ok: true, value: { action: "none" } });
    expect(table.share).not.toHaveBeenCalled();
    await run({ refresh: true }, port);
    expect(table.share).toHaveBeenCalledWith(TABLE, ["spell"], 4);
  });

  it("removes the share instead when the saved sources leave GM homebrew out, every sharer's for the owner", async () => {
    const { table, port } = host({ shares: [share(ME, [copy("spell")]), share("asst", [copy("x")])] });
    expect(await run({ entries: ["spell"] }, port, [SRD])).toEqual({ ok: true, value: { action: "removed", sharers: [ME, "asst"] } });
    expect(table.removeShare).toHaveBeenNthCalledWith(1, TABLE, ME);
    expect(table.removeShare).toHaveBeenNthCalledWith(2, TABLE, "asst");
    expect(table.share).not.toHaveBeenCalled();
  });

  it("refuses an entry the picker would not offer, and a malformed input, before sending anything", async () => {
    const { table, port } = host();
    expect(await run({ entries: ["cf", "nope"] }, port)).toEqual({ ok: false, message: expect.stringContaining("cf, nope") });
    expect(await run({ entries: "spell" }, port)).toMatchObject({ ok: false });
    expect(await run({ pick: [] }, port)).toEqual({ ok: false, message: expect.stringContaining("Unknown input pick") });
    expect(table.share).not.toHaveBeenCalled();
  });

  it("reports the database's refusal by the entry's name", async () => {
    const { table, port } = host();
    vi.mocked(table.share).mockResolvedValue({ ok: false, error: "invalid", detail: "class" });
    expect(await run({ entries: ["class"] }, port)).toEqual({ ok: false, message: expect.stringContaining("\"lamp!\" cannot be shared") });
    vi.mocked(table.share).mockResolvedValue({ ok: false, error: "guest" });
    expect(await run({ entries: ["class"] }, port)).toEqual({ ok: false, message: "A guest account cannot bring homebrew to a table" });
  });

  it("lets the owner remove another sharer's share at once, as the picker's remove button does", async () => {
    const { table, port } = host({ shares: [share(ME, [copy("spell")]), share("asst", [copy("x")])] });
    const now = (input: unknown) => gmHomebrewStep.runNow!(input, { tableId: TABLE, locale: "en", port });
    expect(await now({ remove: ["asst", "asst"] })).toEqual({ ok: true, value: { action: "removed", sharers: ["asst"] } });
    expect(table.removeShare).toHaveBeenCalledExactlyOnceWith(TABLE, "asst");
    expect(await now({ remove: [ME, "nobody"] })).toEqual({ ok: false, message: expect.stringContaining(`${ME}, nobody`) });
    expect(await now({ remove: [] })).toMatchObject({ ok: false });
    expect(await now({ entries: [] })).toMatchObject({ ok: false });
    vi.mocked(table.removeShare).mockResolvedValue({ ok: false, error: "forbidden" });
    expect(await now({ remove: ["asst"] })).toEqual({ ok: false, message: expect.stringContaining("asst: Only the table owner") });
    expect(table.removeShare).toHaveBeenCalledTimes(2);
  });

  it("offers an assistant no removal of others' shares, as the picker shows them no remove button", async () => {
    const { table, port } = host({ shares: [share("owner", []), share(ME, [copy("spell")])], ownerId: "owner" });
    expect(await gmHomebrewStep.runNow!({ remove: ["owner"] }, { tableId: TABLE, locale: "en", port })).toMatchObject({ ok: false });
    expect(table.removeShare).not.toHaveBeenCalled();
  });

  it("names the ports it needs, so a host without them leaves it out", async () => {
    expect(gmHomebrewStep.ports.map((port) => port.id)).toEqual([dndHomebrewStorePort.id, dndTableHomebrewPort.id]);
    expect(await gmHomebrewStep.read({ tableId: TABLE, locale: "en", port: hostPortReader([]) })).toMatchObject({ ok: false });
  });
});
