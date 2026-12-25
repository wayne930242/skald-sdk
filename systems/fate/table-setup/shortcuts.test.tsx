import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TableSetupOptions } from "@skald/sheet-sdk/modules/systems";
import appEn from "@skald/sheet-sdk/messages/en.json";
import { FateTableSetupEditor } from "./editor";
import { loadFateTableSetupMessages } from "./messages";
import { emptyFateTableSetup, type FateTableSetupConfig } from "./config";

// ADR 0031: with the recipe in the template's option slots, Fate's part of the
// drawer is only the shortcuts, and they write the slots' values.

afterEach(() => cleanup());

async function mount(options?: { config: TableSetupOptions; onChange: (config: TableSetupOptions) => void }, config: FateTableSetupConfig = emptyFateTableSetup()) {
  const messages = { ...appEn, ...(await loadFateTableSetupMessages("en")) };
  const onChange = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <FateTableSetupEditor tableId="t1" registerAfterSave={() => () => undefined} config={config} onChange={onChange} templateOptions={options} />
    </NextIntlClientProvider>,
  );
  return { onChange, messages: messages as unknown as { fateTableSetup: { recipes: Record<string, string>; items: Record<string, string> } } };
}

describe("Fate's part of the drawer", () => {
  it("offers the shortcuts over the slots and no axis rows of its own", async () => {
    const onOptions = vi.fn();
    const { onChange, messages } = await mount({ config: {}, onChange: onOptions });
    fireEvent.click(await screen.findByRole("button", { name: messages.fateTableSetup.recipes.unified }));
    expect(onOptions).toHaveBeenCalledWith({ values: { stress: { value: { option: "unified" }, policy: "locked" } } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText(messages.fateTableSetup.items.stress)).not.toBeInTheDocument();
  });

  it("keeps the older recipe editor while an older setup the slots cannot take is still there", async () => {
    // A point budget over the slot's 100 does not convert (withLegacyOptions keeps the older part).
    const legacy: FateTableSetupConfig = { selection: {}, overrides: { pointBudget: { value: 150, policy: "locked" } } };
    const { messages } = await mount({ config: {}, onChange: vi.fn() }, legacy);
    expect(await screen.findByText(messages.fateTableSetup.items.stress)).toBeInTheDocument();
  });

  it("keeps the older recipe editor for a template without the slots", async () => {
    const { messages } = await mount();
    expect(await screen.findByText(messages.fateTableSetup.items.stress)).toBeInTheDocument();
  });
});
