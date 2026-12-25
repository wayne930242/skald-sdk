import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Schema } from "@skald/types/schema";
import appEn from "@skald/sheet-sdk/messages/en.json";
import { SchemaDataContext, SchemaStaticContext } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { SheetModeProvider } from "@skald/sheet-sdk/modules/character/ui/renderer/sheet-mode";
import { dndPartyStatus } from "../../table-rules/party-status";
import { dndCreatureData, type DndCreature } from "../domain/creature";
import { DndCreatureView } from "./creature-view";

const executeRoll = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@skald/sheet-sdk/modules/rolls/ui/context/roll-context", () => ({
  useRollOptional: () => ({ executeRoll, characterId: "npc-1" }),
}));

type Data = Record<string, unknown>;
let latest: Data = {};

function Harness({ initial, edit }: { initial: Data; edit: boolean }) {
  const [data, setData] = useState(initial);
  const updateData = (update: (current: Data) => Data | null) => {
    const patch = update(latest);
    if (!patch) return false;
    latest = { ...latest, ...patch };
    setData(latest);
    return true;
  };
  return (
    <SchemaStaticContext.Provider value={{ schema: { fields: {} } as unknown as Schema, editable: true, setupMode: edit, printMode: false, viewMode: "web", setData: () => {}, updateData, onBlur: () => {} }}>
      <SchemaDataContext.Provider value={{ data }}>
        <SheetModeProvider mode={edit ? "edit" : "play"}>
          <DndCreatureView />
        </SheetModeProvider>
      </SchemaDataContext.Provider>
    </SchemaStaticContext.Provider>
  );
}

async function mount(card: Data = dndCreatureData("goblin-warrior"), edit = false) {
  latest = { name: "地精戰士", ...card };
  await act(async () => {
    render(
      <NextIntlClientProvider locale="en" messages={appEn} timeZone="UTC">
        <Harness initial={latest} edit={edit} />
      </NextIntlClientProvider>,
    );
  });
  await waitFor(() => expect(document.querySelector("[data-dnd-creature-ac]")).not.toBeNull(), { timeout: 10_000 });
}

const card = () => latest.dndCreature as DndCreature;
const roll = (key: string) => document.querySelector<HTMLButtonElement>(`[data-dnd-creature-roll="${key}"]`)!;

describe("DndCreatureView", () => {
  beforeEach(() => {
    executeRoll.mockReset();
    executeRoll.mockResolvedValue({ rolled: 4 });
  });

  it("shows the goblin warrior's AC, HP and source from the SRD corpus", async () => {
    await mount();
    expect(document.querySelector("[data-dnd-creature-ac]")?.textContent).toBe("15");
    expect(document.querySelector("[data-dnd-creature-hp]")?.getAttribute("data-dnd-creature-hp")).toBe("10");
    expect(document.querySelector("[data-dnd-creature-hp]")?.getAttribute("data-dnd-creature-hp-max")).toBe("10");
    expect(screen.getByText("From SRD 5.2.1: Goblin Warrior")).toBeInTheDocument();
    expect(document.querySelector("[data-dnd-creature-attribution]")?.textContent).toContain("CC BY 4.0");
    expect(screen.getByRole("heading", { name: "地精戰士" })).toBeInTheDocument();
  });

  it("lists a creature's other speeds after its walking speed", async () => {
    await mount(dndCreatureData("adult-black-dragon"));
    expect(document.querySelector("[data-dnd-creature-speed]")?.textContent).toBe("40 ft., Fly 80 ft., Swim 40 ft.");
  });

  it("rolls the stat block's attack as a d20 Test +4 and its damage expression, under creature keys", async () => {
    await mount();
    const attacks = [...document.querySelectorAll<HTMLButtonElement>('[data-dnd-creature-roll^="dnd-creature:attack:"]')];
    expect(attacks.length).toBe(2);
    await act(async () => { fireEvent.click(attacks[0]); });
    await waitFor(() => expect(executeRoll).toHaveBeenCalled());
    expect(executeRoll).toHaveBeenLastCalledWith({ expression: "{{#d20[@mod]}}" }, { mod: 4 }, "Attack", { adv: 0 }, { rollKey: expect.stringMatching(/^dnd-creature:attack:4$/) });
    const damage = [...document.querySelectorAll<HTMLButtonElement>('[data-dnd-creature-roll^="dnd-creature:damage:"]')];
    expect(damage.length).toBeGreaterThanOrEqual(2);
    await act(async () => { fireEvent.click(damage[0]); });
    expect(executeRoll).toHaveBeenLastCalledWith({ expression: "1d6+2" }, {}, "Damage 1d6+2", undefined, { rollKey: expect.stringMatching(/^dnd-creature:damage:1d6\+2$/) });
  });

  it("rolls saves and initiative from the stat block", async () => {
    await mount();
    await act(async () => { fireEvent.click(roll("dnd-creature:save:dex")); });
    expect(executeRoll).toHaveBeenLastCalledWith({ expression: "{{#d20[@mod]}}" }, { mod: 2 }, expect.any(String), { adv: 0 }, { rollKey: "dnd-creature:save:dex" });
    await act(async () => { fireEvent.click(roll("dnd-creature:initiative")); });
    expect(executeRoll).toHaveBeenLastCalledWith({ expression: "{{#d20[@mod]}}" }, { mod: 2 }, "Initiative", { adv: 0 }, { rollKey: "dnd-creature:initiative" });
  });

  it("takes damage and toggles a condition through validated writes", async () => {
    await mount();
    const hp = within(document.querySelector<HTMLElement>("[data-dnd-creature-hp]")!);
    fireEvent.change(hp.getByLabelText("Damage or healing amount"), { target: { value: "3" } });
    fireEvent.click(hp.getByRole("button", { name: "Damage" }));
    expect(card().damage).toBe(3);
    expect(hp.getByText("7 / 10")).toBeInTheDocument();
    fireEvent.click(document.querySelector('[data-dnd-creature-condition="poisoned"]')!);
    expect(card().conditions).toEqual(["poisoned"]);
  });

  it("names a missing entry and keeps the tracked hit points", async () => {
    latest = {};
    await act(async () => {
      render(
        <NextIntlClientProvider locale="en" messages={appEn} timeZone="UTC">
          <Harness initial={{ name: "Ghost", ...dndCreatureData("no-such-creature") }} edit={false} />
        </NextIntlClientProvider>,
      );
    });
    await waitFor(() => expect(document.querySelector('[data-dnd-creature-unavailable="entry"]')).not.toBeNull(), { timeout: 10_000 });
    expect(document.querySelector("[data-dnd-creature-hp]")).not.toBeNull();
  });
});

describe("dndPartyStatus", () => {
  it("returns no rows for a creature card, so no player defaults show", () => {
    const schema = { fields: { hp: { id: "hp", type: "resource", max: 10 } } } as unknown as Schema;
    expect(dndPartyStatus(schema, dndCreatureData("goblin-warrior"))).toEqual([]);
  });
});

describe("DndCreaturePreview", () => {
  it("shows the SRD stat block read-only, with no roll buttons", async () => {
    const { DndCreaturePreview } = await import("./creature-preview");
    await act(async () => {
      render(
        <NextIntlClientProvider locale="en" messages={appEn} timeZone="UTC">
          <DndCreaturePreview catalogId="dnd5e-2024-srd" entryId="goblin-warrior" />
        </NextIntlClientProvider>,
      );
    });
    await waitFor(() => expect(document.querySelector('[data-dnd-creature-preview="goblin-warrior"]')).not.toBeNull(), { timeout: 10_000 });
    expect(screen.getByRole("columnheader", { name: "Mod" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "Save" })).toBeVisible();
    expect(screen.getAllByText(/Scimitar/).length).toBeGreaterThan(0);
    expect(document.querySelector("[data-dnd-creature-roll]")).toBeNull();
  });
});
