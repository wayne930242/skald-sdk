// The sheet's own labels and preset labels fail to load: the play view says so and loads them again on request.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import type { Schema } from "@skald/types/schema";
import type { LoadedSystem } from "@skald/types/system";
import en from "@skald/sheet-sdk/messages/en.json";
import schemaJson from "@skald/system-fate/data/fate-condensed/schema.json";
import defaultData from "@skald/system-fate/data/fate-condensed/default-data.json";
import { SchemaDataContext, SchemaStaticContext } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { FatePlayView } from "./play-view";

// The real chunks, unreadable while `failing`: the loaders' own cache and retry run.
const chunks = vi.hoisted(() => {
  const state = { failing: true };
  const gate = (actual: { default: unknown }) => ({
    get default() {
      if (state.failing) throw new Error("chunk");
      return actual.default;
    },
  });
  return { state, gate };
});
vi.mock("@skald/system-fate/data/fate-condensed/messages/v2-play/en.json", async (original) => chunks.gate(await original()));
vi.mock("@skald/system-fate/data/fate-condensed/presets/labels/en.json", async (original) => chunks.gate(await original()));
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

it("offers a retry that loads the failed labels again, then shows the sheet", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  // `use` suspends while rendering: an awaited act lets the settled loads resume it.
  const { container } = await act(async () => render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <SchemaStaticContext.Provider value={{ schema, editable: true, setupMode: false, printMode: false, viewMode: "web", setData: () => {}, onBlur: () => {} }}>
        <SchemaDataContext.Provider value={{ data: defaultData }}>
          <FatePlayView system={system} slots={{}} />
        </SchemaDataContext.Provider>
      </SchemaStaticContext.Provider>
    </NextIntlClientProvider>,
  ));
  expect(await screen.findByRole("alert")).toHaveTextContent(en.sheetUi.pluginLoadFailed);
  chunks.state.failing = false;
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: en.sheetUi.pluginLoadRetry }));
  });
  await waitFor(() => expect(container.querySelector("[data-fate-play-view]")).not.toBeNull(), { timeout: 10_000 });
  expect(screen.queryByRole("alert")).toBeNull();
});
