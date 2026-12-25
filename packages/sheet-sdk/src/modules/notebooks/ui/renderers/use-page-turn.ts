import { useLayoutEffect, useRef, useState, type RefObject } from "react";

export type PageSide = "front" | "back";
type Face = RefObject<HTMLElement | null>;

/** Where in a face the reader is: its nth block, and how far down that one. */
interface Place {
  blocks: number;
  at: number;
  into: number;
}

function paneOf(face: HTMLElement): HTMLElement | null {
  for (let el = face.parentElement; el; el = el.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}
const topOf = (pane: HTMLElement) => pane.getBoundingClientRect().top + pane.clientTop;
/** On a paper the blocks stand in its sheets, and the running text of a clipping in a box of its own. */
function blocksOf(face: HTMLElement): Element[] {
  const sheets = Array.from(face.querySelectorAll("[data-sheet]"));
  if (sheets.length === 0) return Array.from(face.querySelector(".prose")?.children ?? []);
  return sheets.flatMap((sheet) => Array.from(sheet.children)).flatMap((el) => (el.matches("[data-columns]") ? Array.from(el.children) : [el]))
    // The rule before the next sheet of a letter has no place.
    .filter((el) => !el.matches("[hidden]"));
}

/** null while the head of the page is in view: then a turn moves nothing. */
function placeIn(face: HTMLElement): Place | null {
  const pane = paneOf(face);
  if (!pane || face.getBoundingClientRect().top >= topOf(pane)) return null;
  const blocks = blocksOf(face);
  // A block of which only the last few pixels show has been read.
  const at = blocks.findIndex((block) => block.getBoundingClientRect().bottom > topOf(pane) + 8);
  if (at === -1) return { blocks: blocks.length, at, into: 0 };
  const { top, height } = blocks[at].getBoundingClientRect();
  return { blocks: blocks.length, at, into: height > 0 ? Math.max(0, (topOf(pane) - top) / height) : 0 };
}

/** The same passage of the other side where both have as many blocks, else its head. */
function goTo(face: HTMLElement, { blocks: count, at, into }: Place) {
  const pane = paneOf(face);
  if (!pane) return;
  const blocks = blocksOf(face);
  const same = at !== -1 && blocks.length === count;
  const { top, height } = (same ? blocks[at] : face).getBoundingClientRect();
  pane.scrollTop += top + (same ? into * height : 0) - topOf(pane);
}

/**
 * The turn of a page, however often it is drawn (in its pane, and over the whole screen). `side` is null until the first
 * turn, so that nothing moves when a page opens. A page that loses its back is on its front again.
 */
export function usePageTurn(hasBack: boolean): { side: PageSide | null; turn(shown: Face): void } {
  const [side, setSide] = useState<PageSide | null>(null);
  if (!hasBack && side !== null) setSide(null);
  const left = useRef<{ face: Face; place: Place } | null>(null);
  useLayoutEffect(() => {
    const was = left.current;
    left.current = null;
    if (was?.face.current) goTo(was.face.current, was.place);
  }, [side]);
  return {
    side,
    turn(face) {
      const place = face.current && placeIn(face.current);
      left.current = place ? { face, place } : null;
      setSide(side === "back" ? "front" : "back");
    },
  };
}
