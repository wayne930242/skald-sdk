import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadSheetPlayMessages } from "../../messages";
import { StatusChips } from "../status-chips";
import { VitalStepper } from "../vital-stepper";

let messages: AbstractIntlMessages;
beforeAll(async () => { messages = await loadSheetPlayMessages("en"); });
const mount = (children: ReactNode) => render(
  <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>{children}</NextIntlClientProvider>,
);
const track = { marker: "x", id: "energy", name: "Energy", current: 4, max: 8, top: 8, layout: "card" } as const;

function draft(value: string) {
  fireEvent.click(screen.getByRole("button", { name: /Enter Energy/ }));
  const input = screen.getByRole("spinbutton", { name: "Enter Energy" });
  fireEvent.change(input, { target: { value } });
  return input;
}

describe("VitalStepper", () => {
  it("steps by one, commits on Enter or blur and clamps to the track", () => {
    const change = vi.fn();
    mount(<VitalStepper {...track} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "Energy −1" }));
    fireEvent.click(screen.getByRole("button", { name: "Energy +1" }));
    fireEvent.keyDown(draft("20"), { key: "Enter" });
    fireEvent.blur(draft("-3"));
    expect(change.mock.calls).toEqual([[3], [5], [8], [0]]);
  });

  it("cancels on Escape without a write", () => {
    const change = vi.fn();
    mount(<VitalStepper {...track} onChange={change} />);
    fireEvent.keyDown(draft("7"), { key: "Escape" });
    expect(change).not.toHaveBeenCalled();
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getByRole("button", { name: /Enter Energy/ })).toHaveTextContent("4/8");
  });

  it("renders the marked face without buttons on a read-only tile", () => {
    const view = mount(<VitalStepper {...track} overridden />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(view.container.querySelector('[data-x-vital="energy"] [data-x-vital-value="energy"] [data-x-overridden]')).toHaveTextContent("*");
  });
});

const markers = [
  { id: "tired", label: "Tired", tone: "warn" },
  { id: "spent", label: "Spent", tone: "risk", derived: true },
] as const;
const active = new Set(["spent"]);

describe("StatusChips", () => {
  it("shows active chips to readers without toggle buttons", () => {
    const view = mount(<StatusChips marker="x" markers={markers} active={active} />);
    expect(view.container.querySelector('[data-x-flag="spent"]')).toHaveTextContent("Spent");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("only lets an editor toggle non-derived markers", async () => {
    const toggle = vi.fn();
    mount(<StatusChips marker="x" markers={markers} active={active} toggle={toggle} />);
    fireEvent.click(screen.getByRole("button", { name: "Status" }));
    fireEvent.click(await screen.findByRole("button", { name: "Tired", pressed: false }));
    expect(toggle).toHaveBeenCalledWith(markers[0]);
    expect(screen.queryByRole("button", { name: "Spent" })).toBeNull();
  });
});
