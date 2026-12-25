import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { PrintTable } from "../print-table";

it("allocates width by weight and leaves a cell per column in every blank row", () => {
  const { container } = render(<PrintTable columns={[
    { key: "a", label: "A", weight: 1, className: "emphasis" },
    { key: "b", label: "B", weight: 3 },
  ]} rows={[{ key: "first", cells: { a: 0, b: "filled" } }]} blankRows={2} rowHeight={14} />);
  expect(Array.from(container.querySelectorAll("col"), col => col.style.width)).toEqual(["25%", "75%"]);
  const rows = container.querySelector("tbody")!.rows;
  expect(rows).toHaveLength(3);
  expect(rows[0].cells[0].textContent).toBe("0");
  expect(rows[0].cells[0].className).toBe("emphasis");
  for (const row of Array.from(rows).slice(1)) {
    expect(Array.from(row.cells, cell => cell.textContent)).toEqual(["", ""]);
  }
});
