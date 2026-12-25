// A label chunk that fails to load is kept, shows the error with 重試 once, and is
// imported once per press, at the whole sheet, a tab and a dialog.
import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { zhWithheld } from "../../../__tests__/zh-withheld";
import { loadDndHarness, mountDnd, openTab, type DndHarness } from "./dnd-harness";

const chunks = vi.hoisted(async () => {
  const { failingChunk } = await import("@skald/sheet-sdk/testing/failing-chunk");
  return { play: failingChunk(), economy: failingChunk(), magic: failingChunk() };
});
vi.mock("@skald/system-dnd5e/data/dnd5e-2024/messages/play/zh-TW.json", async (original) => (await chunks).play.gate(await original()));
vi.mock("@skald/system-dnd5e/data/dnd5e-2024/messages/economy/zh-TW.json", async (original) => (await chunks).economy.gate(await original()));
// Fails at the loader: only load-corpus.ts may name the corpus files (budgets test).
vi.mock("../../../reference/load-corpus", async (original) => {
  const actual = await original<typeof import("../../../reference/load-corpus")>();
  const { magic } = await chunks;
  return {
    ...actual,
    loadEnglishIndex: async (kind: string) => {
      const index = await actual.loadEnglishIndex(kind);
      return kind === "item-magic" ? magic.gate({ default: index }).default as typeof index : index;
    },
  };
});
// The row text editor's chunk: reading its export fails while `failing`.
const textEditor = vi.hoisted(() => ({ failing: true }));
vi.mock("../text-editor", async (original) => {
  const actual = await original<typeof import("../text-editor")>();
  return {
    ...actual,
    get RowTextDialog() {
      if (textEditor.failing) throw new Error("chunk load failed");
      return actual.RowTextDialog;
    },
  };
});
const purse = vi.hoisted(() => ({ fails: true, imports: 0 }));
vi.mock("../purse-dialog", async (original) => {
  purse.imports += 1;
  if (purse.fails) throw new Error("chunk load failed");
  return original();
});
vi.mock("@skald/sheet-sdk/modules/rolls/ui/context/roll-context", async (original) => ({
  ...(await original<object>()),
  useRollOptional: () => null,
}));
vi.setConfig({ testTimeout: 30_000 });

let harness: DndHarness;
beforeAll(async () => {
  harness = await loadDndHarness({ preload: false });
}, 30_000);

const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
});
const retry = () => act(async () => {
  fireEvent.click(screen.getByRole("button", { name: "重試" }));
});

const zhSkipped = zhWithheld("messages/zh-TW.json", "messages/play/zh-TW.json", "messages/play-tabs/zh-TW.json", "messages/economy/zh-TW.json");
describe.skipIf(zhSkipped)("D&D play view with a chunk that fails to load", () => {
  it("shows the sheet's error instead of a blank, and the sheet after a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { play } = await chunks;
    await mountDnd(harness, { awaitSheet: false });
    expect(await screen.findByRole("alert", {}, { timeout: 10_000 })).toHaveTextContent("角色卡載入失敗。");
    await settle();
    expect(play.loads).toBe(1);
    play.failing = false;
    await retry();
    expect(await screen.findByRole("tab", { name: "戰鬥" }, { timeout: 10_000 })).toBeInTheDocument();
    expect(play.loads).toBe(2);
  });

  it("keeps a failed tab to the tab, then shows it after a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { economy } = await chunks;
    await mountDnd(harness);
    await openTab("物品");
    expect(await screen.findByRole("alert", {}, { timeout: 10_000 })).toHaveTextContent("角色卡載入失敗。");
    await settle();
    expect(economy.loads).toBe(1);
    expect(screen.getByRole("tab", { name: "戰鬥" })).toBeInTheDocument();
    economy.failing = false;
    await retry();
    await vi.waitFor(() => expect(document.querySelector("[data-play-items-tab]")).not.toBeNull(), { timeout: 10_000 });
    expect(economy.loads).toBe(2);
  });

  it("shows a failed dialog's error in a dialog, then the dialog after a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { economy, magic } = await chunks;
    economy.failing = false;
    await mountDnd(harness);
    await openTab("物品");
    await vi.waitFor(() => expect(document.querySelector("[data-open-shop]")).not.toBeNull(), { timeout: 10_000 });
    await act(async () => {
      fireEvent.click(document.querySelector("[data-open-shop]")!);
    });
    const dialog = await screen.findByRole("dialog", {}, { timeout: 10_000 });
    expect(within(dialog).getByRole("button", { name: "重試" })).toBeInTheDocument();
    await settle();
    expect(magic.loads).toBe(1);
    magic.failing = false;
    await retry();
    await vi.waitFor(() => expect(document.querySelector("[data-shop-dialog]")).not.toBeNull(), { timeout: 10_000 });
    expect(magic.loads).toBe(2);
  });

  it("keeps the items tab behind a failed coin purse, then shows the purse after a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { play, economy } = await chunks;
    play.failing = false;
    economy.failing = false;
    await mountDnd(harness);
    await openTab("物品");
    await vi.waitFor(() => expect(document.querySelector("[data-open-purse]")).not.toBeNull(), { timeout: 10_000 });
    await act(async () => {
      fireEvent.click(document.querySelector("[data-open-purse]")!);
    });
    const dialog = await screen.findByRole("dialog", {}, { timeout: 10_000 });
    expect(within(dialog).getByRole("alert")).toHaveTextContent("角色卡載入失敗。");
    expect(document.querySelector("[data-open-purse]")).not.toBeNull();
    expect(purse.imports).toBe(1);
    purse.fails = false;
    await retry();
    await vi.waitFor(() => expect(document.querySelector("[data-purse-dialog]")).not.toBeNull(), { timeout: 10_000 });
    expect(purse.imports).toBe(2);
  });

  it("closes a row editor's error, and opens the editor after a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { play, economy } = await chunks;
    play.failing = false;
    economy.failing = false;
    await mountDnd(harness, { extra: { features: [{ id: "f1", name: "回氣", ref: "", origin: "custom", text: "恢復生命值。" }] } });
    await openTab("特性");
    const openEditor = async () => {
      const trigger = await screen.findByRole("button", { name: "回氣的選項" }, { timeout: 10_000 });
      await act(async () => { fireEvent.keyDown(trigger, { key: "Enter" }); });
      const menu = await screen.findByRole("menu");
      await act(async () => { fireEvent.click(within(menu).getByRole("menuitem", { name: "編輯文字" })); });
    };
    await openEditor();
    const error = await screen.findByRole("dialog", {}, { timeout: 10_000 });
    expect(within(error).getByRole("alert")).toHaveTextContent("角色卡載入失敗。");
    await act(async () => { fireEvent.keyDown(error, { key: "Escape" }); });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await openEditor();
    await screen.findByRole("dialog", {}, { timeout: 10_000 });
    textEditor.failing = false;
    await retry();
    expect(await screen.findByRole("textbox", { name: "編輯回氣的文字" }, { timeout: 10_000 })).toBeInTheDocument();
  });
});
