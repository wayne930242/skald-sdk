// The tray, the skill chips and the aspect cards' invoke wait for one label chunk. Only
// The tray shows a retry when it fails, and that retry brings all of them back.
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import type { Schema } from "@skald/types/schema";
import type { LoadedSystem } from "@skald/types/system";
import en from "@skald/sheet-sdk/messages/en.json";
import systemEn from "@skald/system-fate/data/fate-condensed/messages/en.json";
import schemaJson from "@skald/system-fate/data/fate-condensed/schema.json";
import defaultData from "@skald/system-fate/data/fate-condensed/default-data.json";
import { SchemaDataContext, SchemaStaticContext } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { RollProvider } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { FatePlayView } from "./play-view";

const chunk = vi.hoisted(async () => (await import("@skald/sheet-sdk/testing/failing-chunk")).failingChunk());
vi.mock("@skald/system-fate/data/fate-condensed/messages/v2-rolls/en.json", async (original) => (await chunk).gate(await original()));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
afterEach(cleanup);

const schema = schemaJson as unknown as Schema;
const system = {
  config: { id: "fate-condensed", sheetComponent: "fate" },
  runtime: { systemId: "s", templateVersionId: "v", builtinTemplate: true },
  schema,
  template: { pages: [] },
  defaultData,
  mappings: {},
  gameData: {},
} as unknown as LoadedSystem;
const data = {
  ...defaultData,
  name: "Shen",
  fatePoints: 1,
  aspects: { format: 2, aspects: [{ id: "highConcept", kind: "highConcept", text: "Hunted Loyalist", freeInvokes: 0, secret: false }] },
  skills: { skills: [{ id: "fight", name: "Fight", level: 4 }] },
};

it("brings the chips and the invoke back with the tray's retry", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const labels = await chunk;
  await act(async () => {
    render(
      <NextIntlClientProvider locale="en" messages={{ ...en, ...systemEn, roll: { ...en.roll, ...systemEn.roll } }} timeZone="UTC">
        <RollProvider characterId="c" characterName="Shen">
          <SchemaStaticContext.Provider value={{ schema, editable: true, setupMode: false, printMode: false, viewMode: "web", setData: () => {}, onBlur: () => {} }}>
            <SchemaDataContext.Provider value={{ data }}>
              <FatePlayView system={system} />
            </SchemaDataContext.Provider>
          </SchemaStaticContext.Provider>
        </RollProvider>
      </NextIntlClientProvider>,
    );
  });
  const rolls = () => document.querySelector("[data-fate-slot='rolls']") as HTMLElement;
  const chip = () => document.querySelector("[data-fate-roll-trigger='fight']");
  const invoke = () => within(document.querySelector("[data-fate-aspect='highConcept']") as HTMLElement)
    .getAllByRole("button").find((button) => /^invoke/i.test(button.getAttribute("aria-label") ?? button.textContent ?? ""));
  await waitFor(() => expect(within(rolls()).getByRole("alert")).toBeInTheDocument(), { timeout: 10_000 });
  expect(chip()).toBeNull();
  expect(invoke()).toBeDisabled();
  expect(labels.loads).toBe(1);

  labels.failing = false;
  await act(async () => {
    fireEvent.click(within(rolls()).getByRole("button", { name: en.errorPages.error.retry }));
  });
  await waitFor(() => expect(chip()).not.toBeNull(), { timeout: 10_000 });
  await waitFor(() => expect(invoke()).toBeEnabled());
  expect(within(rolls()).queryByRole("alert")).toBeNull();
  expect(labels.loads).toBe(2);
});
