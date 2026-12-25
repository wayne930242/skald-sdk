import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { SystemProvider } from "@skald/sheet-sdk/components/providers/system-provider";
import { SystemPluginProvider } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-provider";
import { buildSystemPluginRenderUiCatalog } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { dnd5ePluginRenderUi } from "../../../plugin.render.ui";
import { RollShortcutScope } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-shortcuts";
import { shortcutsForCharacter, useRollShortcutStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-shortcut-store";
import { anyZhWithheld } from "../../../__tests__/zh-withheld";
import { loadDndHarness, mountDnd, type DndHarness } from "./dnd-harness";

/** The card's offered rolls the peek row marks as its attribute row, in the sheet's order. */
function attributeRow() {
  return [...shortcutsForCharacter(useRollShortcutStore.getState().sources, "c-bran").values()]
    .filter((shortcut) => shortcut.peekLabel)
    .map(({ peekLabel, value, roll }) => ({ label: peekLabel!, value, roll }));
}

/**
 * PLAN D9: D&D 2024's own peek row in the phone drawer. The player's card offers its six ability
 * checks (marked for the peek's attribute row) and its skills (the chat's frequent skills); a chip
 * rolls as a tap on the card does.
 */
const executeRoll = vi.hoisted(() => vi.fn(async () => null));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }) }));
vi.mock("@skald/sheet-sdk/modules/rolls/ui/context/roll-context", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRollOptional: () => ({ executeRoll, nextModifier: 0 }),
}));
vi.setConfig({ testTimeout: 30_000 });

let harness: DndHarness;
beforeAll(async () => {
  harness = await loadDndHarness();
});
beforeEach(() => {
  useRollShortcutStore.getState().reset();
  executeRoll.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const scores = { str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 12 };

describe("D&D 2024's peek row (D9 override)", () => {
  it.skipIf(anyZhWithheld)("marks the player's six ability checks for the peek, in the sheet's order, with their modifiers", async () => {
    await mountDnd(harness, { width: 390, extra: scores, wrap: (sheet) => <RollShortcutScope characterId="c-bran">{sheet}</RollShortcutScope> });
    expect(attributeRow().map((chip) => chip.label)).toEqual(["力量", "敏捷", "體質", "智力", "睿知", "魅力"]);
    expect(attributeRow().map((chip) => chip.value)).toEqual([0, 2, 2, 0, 3, 1]);
  });

  it.skipIf(anyZhWithheld)("rolls a chip through the card, as a tap on the ability does", async () => {
    await mountDnd(harness, { width: 390, extra: scores, wrap: (sheet) => <RollShortcutScope characterId="c-bran">{sheet}</RollShortcutScope> });
    const wisdom = attributeRow().find((chip) => chip.label === "睿知")!;
    wisdom.roll();
    await vi.waitFor(() => expect(executeRoll).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(executeRoll.mock.calls[0])).toContain("睿知檢定");
  });

  it.skipIf(anyZhWithheld)("offers its skills to the frequent-skill chips, unmarked", async () => {
    await mountDnd(harness, { width: 390, extra: scores, wrap: (sheet) => <RollShortcutScope characterId="c-bran">{sheet}</RollShortcutScope> });
    const shortcuts = shortcutsForCharacter(useRollShortcutStore.getState().sources, "c-bran");
    expect(shortcuts.get("感知")).toMatchObject({ key: "perception", peekLabel: undefined });
  });

  it("opens d20 choices for a frequent skill with exhaustion and the current macro arguments", async () => {
    await mountDnd(harness, { locale: "en", width: 390, extra: { ...scores, exhaustion: 2 }, wrap: sheet => (
      <SystemPluginProvider catalog={buildSystemPluginRenderUiCatalog([dnd5ePluginRenderUi])}>
        <SystemProvider system={{ ...harness.system, dsl: harness.local.dsl }}>
          <RollShortcutScope characterId="c-bran">{sheet}</RollShortcutScope>
        </SystemProvider>
      </SystemPluginProvider>
    ) });
    const skill = shortcutsForCharacter(useRollShortcutStore.getState().sources, "c-bran").get("Perception");
    expect(skill?.adjust).toBeTypeOf("function");
    await act(async () => skill?.adjust?.());
    const dialog = within(await screen.findByRole("dialog", { name: "Perception" }));
    expect(dialog.getByText(/−4/)).toBeInTheDocument();
    expect(executeRoll).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("radio", { name: "Advantage" }));
    fireEvent.click(dialog.getByRole("radio", { name: "+1d4" }));
    fireEvent.click(dialog.getByRole("button", { name: "Roll" }));
    expect(executeRoll).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ d20Penalty: 4 }),
      "Perception", { adv: 1, xn: 1, xd: 4 }, expect.anything());
  });

  it.skipIf(anyZhWithheld)("offers nothing from a card that is not the viewer's own (no scope)", async () => {
    await mountDnd(harness, { width: 390, extra: scores });
    expect(Object.keys(useRollShortcutStore.getState().sources)).toEqual([]);
  });
});
