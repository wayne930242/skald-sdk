import { GM_NOTE_ATTR, REVEAL_BLOCK_ATTR } from "./page-marks";

const MARKED = `[${GM_NOTE_ATTR}], [${REVEAL_BLOCK_ATTR}]`;

/** Only the two layout attributes used by an imported picture (425), never a page's own style. */
export function pictureLayout(image: Element) {
  const width = image.getAttribute("width");
  const align = image.getAttribute("align");
  if (!width || !/^(?:[2-9]\d|100)%$/.test(width) || (align !== "left" && align !== "center" && align !== "right")) return;
  return { width, align } as const;
}

/**
 * An explicit frame holds the picture paragraph, an optional caption and, for a float, the rule. One with a mark of the
 * GM's on any part is none: read as a frame it would lose the mark, and players would get the words.
 */
export function pictureFrame(el: Element) {
  if (el.tagName !== "DIV" || el.childNodes.length !== el.children.length) return;
  if (el.matches(MARKED) || el.querySelector(MARKED)) return;
  const [first, second, third] = el.children;
  if (first?.tagName !== "P" || first.childNodes.length !== 1 || first.firstElementChild?.tagName !== "IMG") return;
  const layout = pictureLayout(first.firstElementChild);
  if (!layout) return;
  const caption = second?.tagName === "P" && !second.childElementCount ? second : undefined;
  const rule = caption ? third : second;
  const side = layout.align !== "center";
  if (el.children.length !== 1 + Number(!!caption) + Number(side) || (side && rule?.tagName !== "HR")) return;
  return {
    picture: first, caption,
    props: { "data-picture-frame": layout.align, style: { width: layout.width, "--picture-width": layout.width } },
  };
}
