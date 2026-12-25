import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { SectionBanner } from "../parts";

it("turns a heading into a side label only when requested", () => {
  const { getByRole, rerender } = render(<SectionBanner vertical>Identity</SectionBanner>);
  expect(getByRole("heading").getAttribute("data-vertical")).toBe("true");
  rerender(<SectionBanner>Identity</SectionBanner>);
  expect(getByRole("heading").hasAttribute("data-vertical")).toBe(false);
});
