import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import { loadSheetPlayMessages } from "../../messages";
import { SkillList } from "../skill-list";
import { selectSkillRows, type SkillRowModel } from "../skill-rows";
import type { SkillRollProps } from "../skill-row";

const rows: SkillRowModel[] = [
  { id: "paddle", names: { en: "Paddle", "zh-TW": "划槳" }, category: "water", categoryNames: { en: "Water", "zh-TW": "水上" }, value: 60, marked: false, canMark: true },
  { id: "sail", names: { en: "Sail", "zh-TW": "航行" }, category: "water", categoryNames: { en: "Water", "zh-TW": "水上" }, value: 20, marked: true, canMark: true },
];
const filters = [
  { id: "any", test: () => true },
  { id: "expert", test: (row: SkillRowModel) => row.value >= 50 },
] as const;

it("matches words across both languages and category names; counts declared filters before applying one", () => {
  for (const query of ["水上 ＰＡＤＤＬＥ", "划槳 WatEr"]) {
    expect(selectSkillRows(rows, query, filters).groups.map(g => g.rows)).toEqual([[rows[0]]]);
  }
  const selection = selectSkillRows(rows, "水上", filters, "expert");
  expect(selection.counts).toEqual({ any: 2, expert: 1 });
  expect(selection.groups).toEqual([{ id: "water", names: rows[0].categoryNames, rows: [rows[0]] }]);
  expect(selectSkillRows(rows, "Sail", filters, "expert")).toEqual({ counts: { any: 1, expert: 0 }, groups: [] });
});

it("omits the pin without onPin; an edit row opens its editor and never rolls", async () => {
  const messages = await loadSheetPlayMessages("en");
  const roll = vi.fn();
  const edit = vi.fn();
  const mark = vi.fn();
  function Roll({ children }: SkillRollProps<SkillRowModel>) {
    return children({ canRoll: true, hasOptions: false, buttonProps: { onClick: roll } });
  }
  function sheet(onEdit?: typeof edit) {
    return <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <SkillList marker="sample" rows={rows} filters={filters} filterLabel={id => id} Roll={Roll} compact={false} onEdit={onEdit} onMark={mark} />
    </NextIntlClientProvider>;
  }
  const { rerender } = render(sheet());
  const row = () => within(screen.getByRole("button", { name: /Paddle: 60/ }).closest("li")!);
  expect(row().queryByRole("button", { name: /favorite/i })).toBeNull();
  fireEvent.click(row().getByRole("checkbox"));
  expect(mark).toHaveBeenCalledWith(rows[0], true);
  fireEvent.click(row().getByRole("button", { name: "Roll Paddle: 60" }));
  expect(roll).toHaveBeenCalledTimes(1);
  rerender(sheet(edit));
  fireEvent.click(row().getByRole("button", { name: "Edit Paddle: 60" }));
  expect(edit).toHaveBeenCalledWith(rows[0]);
  expect(roll).toHaveBeenCalledTimes(1);
  expect(row().queryByRole("checkbox")).toBeNull();
});
