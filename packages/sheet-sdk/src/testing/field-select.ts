import { fireEvent, screen } from "@testing-library/react";
import { flushSync } from "react-dom";

/** Open the real portaled menu; jsdom lacks these browser layout/pointer methods. */
export function openFieldSelect(trigger: HTMLElement) {
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
  if (trigger.getAttribute("aria-expanded") !== "true") {
    flushSync(() => fireEvent.keyDown(trigger, { key: "Enter" }));
  }
  return screen.getByRole("listbox");
}

export function chooseFieldValue(trigger: HTMLElement, value: string) {
  const list = openFieldSelect(trigger);
  const item = [...list.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (node) => node.dataset.fieldValue === value,
  );
  if (!item) throw new Error(`Missing option: ${value}`);
  fireEvent.click(item);
}
