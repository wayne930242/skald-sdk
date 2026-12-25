import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import type { SheetOptionSlot } from "@skald/sheet-sdk/modules/systems";
import { fitsSlot, loadSheetOptionsMessages, readSheetOptions } from "@skald/sheet-sdk/modules/sheet-options";
import { SheetOptionEditor } from "@skald/sheet-sdk/modules/sheet-options/ui/sheet-option-editor";
import { chooseFieldValue } from "@skald/sheet-sdk/testing/field-select";
import appZh from "@skald/sheet-sdk/messages/zh-TW.json";
import editorZh from "@skald/system-fate/data/fate-condensed/messages/v2-options/zh-TW.json";
import editorEn from "@skald/system-fate/data/fate-condensed/messages/v2-options/en.json";
import optionsJson from "@skald/system-fate/data/fate-condensed/options.json";
import { FATE_CUSTOM_OPTION, readFateAxisValue } from "../domain/custom";
import { fateSheetOptions } from "./entry";

// Each recipe axis is a catalog pick or 「自訂」 filled in with a form, never JSON.

afterEach(() => cleanup());
const loadPlugin = async (namespace: string) => (namespace === "fate" ? fateSheetOptions : undefined);
const slots = readSheetOptions(optionsJson).slots;
const slot = (id: string) => slots.find((each) => each.id === id)!;
const sheetOptionsZh = await loadSheetOptionsMessages("zh-TW");

function mount(target: SheetOptionSlot) {
  const values: unknown[] = [];
  function Harness() {
    const [value, setValue] = useState<unknown>(target.default);
    return (
      <SheetOptionEditor id="opt" slot={target} value={value} loadPlugin={loadPlugin} onChange={(next) => {
        setValue(next);
        values.push(next);
      }} />
    );
  }
  render(
    <NextIntlClientProvider locale="zh-TW" messages={{ ...appZh, ...sheetOptionsZh }}>
      <Harness />
    </NextIntlClientProvider>,
  );
  return { last: () => values.at(-1) };
}

const rule = async () => screen.findByRole("combobox", { name: editorZh.fateOptionsEditor.rule });

describe("a Fate axis form", () => {
  it("keeps zh-TW and en keys in step", () => {
    const keys = (catalog: object, prefix = ""): string[] => Object.entries(catalog).flatMap(([key, value]) =>
      typeof value === "object" ? keys(value as object, `${prefix}${key}.`) : [`${prefix}${key}`]);
    expect(keys(editorZh).sort()).toEqual(keys(editorEn).sort());
  });

  it("picks a catalog option", async () => {
    const { last } = mount(slot("stress"));
    chooseFieldValue(await rule(), "unified");
    expect(last()).toEqual({ option: "unified" });
  });

  it("starts 自訂 from the rule picked before and edits a custom skill list", async () => {
    const { last } = mount(slot("skills"));
    chooseFieldValue(await rule(), FATE_CUSTOM_OPTION);
    const started = last() as { option: string; skills: { name: string }[] };
    expect(started.option).toBe(FATE_CUSTOM_OPTION);
    expect(started.skills).toHaveLength(19);
    expect(started.skills.map((skill) => skill.name)).toContain("體魄");
    expect(fitsSlot(slot("skills"), started)).toBe(true);

    const names = screen.getAllByRole("textbox", { name: editorZh.fateOptionsEditor.skills.name });
    fireEvent.change(names[0], { target: { value: "駕駛" } });
    expect((last() as typeof started).skills[0].name).toBe("駕駛");
    expect(readFateAxisValue("skills", last())).not.toBeNull();
  });

  it("passes an unfinished form on as a value its slot refuses, and says so", async () => {
    const { last } = mount(slot("skills"));
    chooseFieldValue(await rule(), FATE_CUSTOM_OPTION);
    fireEvent.click(screen.getByRole("button", { name: editorZh.fateOptionsEditor.skills.add }));
    expect(fitsSlot(slot("skills"), last())).toBe(false);
    expect(screen.getByText(editorZh.fateOptionsEditor.unfinished)).toBeVisible();
    const names = screen.getAllByRole("textbox", { name: editorZh.fateOptionsEditor.skills.name });
    fireEvent.change(names.at(-1)!, { target: { value: "魔法" } });
    expect(fitsSlot(slot("skills"), last())).toBe(true);
    expect(screen.queryByText(editorZh.fateOptionsEditor.unfinished)).not.toBeInTheDocument();
  });

  it("edits stress thresholds and consequences with number fields", async () => {
    const stress = mount(slot("stress"));
    chooseFieldValue(await rule(), FATE_CUSTOM_OPTION);
    const boxes = screen.getAllByRole("spinbutton", { name: editorZh.fateOptionsEditor.stress.boxes });
    fireEvent.change(boxes[0], { target: { value: "5" } });
    expect(stress.last()).toMatchObject({ option: FATE_CUSTOM_OPTION, tracks: "split", thresholds: [{ min: 0, boxes: 5 }, { min: 1, boxes: 4 }, { min: 3, boxes: 6 }] });
    cleanup();

    const injuries = mount(slot("injuries"));
    chooseFieldValue(await rule(), FATE_CUSTOM_OPTION);
    fireEvent.change(screen.getByRole("spinbutton", { name: "嚴重" }), { target: { value: "" } });
    expect(injuries.last()).toEqual({ option: FATE_CUSTOM_OPTION, model: "consequences", mild: 2, moderate: 4, extraMild: 5 });
  });

  it("is usable on a phone: every control is at least 44 px high", async () => {
    mount(slot("scale"));
    chooseFieldValue(await rule(), FATE_CUSTOM_OPTION);
    const form = screen.getByRole("combobox", { name: editorZh.fateOptionsEditor.rule }).closest("[data-fate-option-axis]") as HTMLElement;
    for (const control of within(form).getAllByRole("textbox").concat(within(form).getAllByRole("spinbutton"), within(form).getAllByRole("button"))) {
      expect(control.className, control.outerHTML.slice(0, 80)).toMatch(/min-h-11|size-11|h-11/);
    }
  });
});
