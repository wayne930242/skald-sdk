"use client";

import { useRef, type RefObject } from "react";

/**
 * Focus hand-back for Radix dialogs that a host opens from its own button. Radix only returns
 * focus to a `Dialog.Trigger`, so without a trigger focus falls to the page body on every close.
 * Spread `remember` on `onOpenAutoFocus` and `restore` on `onCloseAutoFocus`: the element focused
 * when the dialog opened gets focus back, or `returnFocusRef.current` when the host names one
 * (for an opener that no longer exists, such as a menu item). Focus the user put elsewhere on
 * purpose, e.g. a chat input beside a non-modal sheet, is left alone.
 */
export function useFocusReturn(returnFocusRef?: RefObject<HTMLElement | null>) {
  const opener = useRef<HTMLElement | null>(null);

  const remember = () => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
  };

  const restore = (event: Event) => {
    // Always take over from Radix, which would focus the missing trigger.
    event.preventDefault();
    const target = returnFocusRef?.current ?? opener.current;
    opener.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    if (target?.isConnected) target.focus();
  };

  return { remember, restore };
}
