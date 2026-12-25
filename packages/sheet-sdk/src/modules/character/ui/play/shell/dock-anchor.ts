/**
 * Where the result dock sits in a play view: the view's DOM marks its sticky top (vitals or tabs)
 * and remembers the row the player last tapped, so the dock can keep clear of both. Every hook is
 * a data attribute built from the view's `marker` (`data-<marker>-dock-top`, …).
 */

/** The play view's root: `[data-<marker>-play-view]`. */
export function playViewAttribute(marker: string): string {
  return `data-${marker}-play-view`;
}

/** On the element that stays on top while the sheet scrolls: the vitals (wide) or the tabs (phone). */
export function dockTopAttribute(marker: string): string {
  return `data-${marker}-dock-top`;
}

const tapped = new WeakMap<Element, Element>();

/** A tap (or focus) inside the play view `root`: remembers the row it hit, the one a roll came from. */
export function rememberTap(root: Element, target: EventTarget | null, marker: string): void {
  if (!(target instanceof Element) || !root.contains(target)) return;
  // The sticky top is always in sight, and the vitals card sits above the tabs: a roll from either
  // has no row to bring into view.
  if (target.closest(`[${dockTopAttribute(marker)}], [data-${marker}-vitals]`)) {
    tapped.delete(root);
    return;
  }
  const row = target.closest(`[data-${marker}-skill], [data-${marker}-attribute], li, tr`) ?? target.closest("button");
  if (row && root.contains(row)) tapped.set(root, row);
}

/** The row last tapped in `root`, while it is still on the page. */
export function tappedRow(root: Element): Element | null {
  const row = tapped.get(root);
  return row && row.isConnected ? row : null;
}

/** The play view root and its sticky top, from an element inside the view (the dock). */
export function playFrameOf(node: Element | null, marker: string): { root: Element | null; top: Element | null } {
  const root = node?.closest(`[${playViewAttribute(marker)}]`) ?? null;
  const top = root?.querySelector(`[${dockTopAttribute(marker)}]`) ?? null;
  return { root, top };
}

/** The element a sheet scrolls in: the nearest scrolling ancestor, else the window (null). */
export function scrollParentOf(element: Element): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/** Pixels of a computed length (`top`, `bottom`) of `element`; 0 when it is not a length. */
export function cssPixels(element: Element, property: "top" | "bottom"): number {
  const value = Number.parseFloat(getComputedStyle(element)[property]);
  return Number.isFinite(value) ? value : 0;
}

/** Where the sticky top ends once it is stuck: its `top` plus its height. */
export function stuckBottom(top: Element | null): number {
  if (!(top instanceof HTMLElement)) return 0;
  return cssPixels(top, "top") + top.offsetHeight;
}

/** The visible box of a sheet's scroll area: the scroll parent's, or the viewport's. */
export function viewportOf(scroller: HTMLElement | null): { top: number; bottom: number } {
  if (!scroller) return { top: 0, bottom: window.innerHeight };
  const box = scroller.getBoundingClientRect();
  return { top: box.top, bottom: box.bottom };
}

/** Scrolls the sheet by `delta` pixels (positive moves the content up). */
export function scrollSheetBy(scroller: HTMLElement | null, delta: number): void {
  if (Math.abs(delta) < 1) return;
  if (scroller) scroller.scrollBy({ top: delta });
  else window.scrollBy({ top: delta });
}
