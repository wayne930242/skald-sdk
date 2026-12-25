/**
 * For a form dialog's `onOpenAutoFocus`. On a touch screen the dialog itself takes the focus instead
 * of its first field, so the on-screen keyboard does not cover the form before anyone asks to type.
 */
export function focusDialogOnTouch(event: Event): void {
  if (!window.matchMedia?.("(pointer: coarse)").matches || !(event.target instanceof HTMLElement)) return;
  event.preventDefault();
  event.target.focus({ preventScroll: true });
}
