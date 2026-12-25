import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { loadSheetPlayMessages } from "../../messages";
import { AmmoCounter } from "../ammo-counter";
import { WeaponCardFrame } from "../weapon-card-frame";

function Card({ max }: { max: number }) {
  const [current, setCurrent] = useState(0);
  const [undo, setUndo] = useState<number | null>(null);
  return (
    <WeaponCardFrame marker="demo" id="row-1" title="Sidearm" meta={["Near", "Far"]}
      actions={<button>Action</button>} alert={<div role="alert">Notice</div>} dialog={<div role="dialog" />}
      ammo={<AmmoCounter marker="demo" name="Sidearm" ammo={{ current, max }} controls={{
        spend: () => setCurrent(current - 1), reload: () => setCurrent(max), setRounds: setCurrent, undo, setUndo,
      }} />}
    />
  );
}

async function mount(max: number) {
  const messages = await loadSheetPlayMessages("en");
  render(<NextIntlClientProvider locale="en" messages={messages} timeZone="UTC"><ul><Card max={max} /></ul></NextIntlClientProvider>);
  return screen.getByRole("listitem");
}

describe("weapon card", () => {
  it("renders the caller's marker, title, metadata and slots", async () => {
    const card = await mount(6);
    expect(card).toHaveAttribute("data-demo-weapon-card", "row-1");
    expect(within(card).getByRole("heading")).toHaveTextContent("Sidearm");
    expect(within(card).getByText("Near, Far")).toBeVisible();
    expect(within(card).getByRole("button", { name: "Action" })).toBeVisible();
    expect(within(card).getByRole("alert")).toHaveTextContent("Notice");
    expect(within(card).getByRole("dialog")).toBeInTheDocument();
  });

  it("puts the caller's action beside the title", async () => {
    const messages = await loadSheetPlayMessages("en");
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <ul><WeaponCardFrame marker="demo" id="row-2" title="Knife" meta={[]} action={<button>Edit Knife</button>} actions={null} /></ul>
      </NextIntlClientProvider>,
    );
    const card = screen.getByRole("listitem");
    expect(within(card).getByRole("heading")).toHaveTextContent("Knife");
    expect(within(card).getByRole("button", { name: "Edit Knife" })).toBeVisible();
  });

  it("disables spend at zero, reloads and restores the previous count on undo", async () => {
    await mount(6);
    const spend = screen.getByRole("button", { name: "Spend one round of Sidearm" });
    const status = screen.getByRole("status");
    expect(spend).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reload Sidearm" }));
    expect(spend).toBeEnabled();
    expect(status).toHaveTextContent("Sidearm ammo: 6/6");
    fireEvent.click(screen.getByRole("button", { name: "Undo reload" }));
    expect(status).toHaveTextContent("Sidearm ammo: 0/6");
    expect(spend).toBeDisabled();
  });

  it.each([12, 13])("shows decorative pips only through capacity twelve (max %i)", async (max) => {
    const card = await mount(max);
    const row = card.querySelector("[data-demo-ammo]");
    expect(row).not.toBeNull();
    expect(row!.querySelectorAll(':scope > span[aria-hidden="true"] > span')).toHaveLength(max === 12 ? 12 : 0);
    expect(screen.getByRole("status")).toHaveTextContent(`Sidearm ammo: 0/${max}`);
  });
});
