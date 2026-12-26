import { GM_NOTE_ATTR, HIDDEN_LINE_ATTR, PLACE_MENTION_ATTR, REVEAL_BLOCK_ATTR, REVEAL_PLACEHOLDER_ATTR } from "../../domain/page-marks";
import type { PaperKind } from "../../domain/page-paper";
import { pictureFrame } from "../../domain/picture-frame";

/** What a block is on its paper, for paper.css. */
type Part =
  | "masthead" | "strip" | "headline" | "deck" | "byline" | "date" | "time" | "letterhead" | "address" | "greeting" | "closing" | "signature"
  | "postscript" | "title" | "office" | "field" | "stamp" | "running" | "chapter" | "picture" | "caption";

export interface PartProps {
  "data-part"?: Part;
  /** An empty line stood before it. */
  "data-gap"?: "";
  "data-sheet"?: "";
  "data-columns"?: "1" | "2";
  "data-scroll"?: "";
  "data-field-label"?: "";
  tabIndex?: 0;
  hidden?: true;
}

export interface Dressed {
  /** What to draw an element with beside what the allowlist leaves of its own. Never read from the stored page. */
  props: ReadonlyMap<Element, PartProps>;
  /** Which letters most of the side is written in: it decides the quotes and the space between lines. */
  script: "han" | "latin";
}

const CHIP = `[data-page-id], [${PLACE_MENTION_ATTR}]`;
/** Drawn whole by base-renderer: they are blocks of their own on any paper. */
const WHOLE = `[${GM_NOTE_ATTR}], [${REVEAL_BLOCK_ATTR}], [${REVEAL_PLACEHOLDER_ATTR}], [${HIDDEN_LINE_ATTR}], [data-journey-card]`;
const BLOCKS = "p, hr, pre, blockquote, ul, ol, li, h1, h2, h3, h4, h5, h6, div, section, aside, table, figure, figcaption";
/** The blocks base-renderer keeps; of another one only what it holds is drawn. */
const KEPT = "p, hr, pre, blockquote, ul, ol, li, h1, h2, h3, h4, h5, h6, div, section, aside, table";
const KEPT_INLINE = "a, b, strong, i, em, u, s, del, strike, code, mark, sub, sup, span, br, img";

const HAN = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-｠]/;
/** A Han character is as wide as two letters. */
const width = (text: string) => Array.from(text.trim()).reduce((sum, char) => sum + (HAN.test(char) ? 2 : 1), 0);

const N = "[〇零元初一二三四五六七八九十廿卅百\\d]+";
const DAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+";
const MONTH = "(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\\.?";
const DATES = [
  new RegExp(`^(?:${DAY})?(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH})(?:,?\\s*\\d{4})?\\.?$`, "i"),
  new RegExp(`^(?:[^\\s，,]{0,4}${N}年)?(?:${N}|[正冬臘])月(?:${N}[日號]|[初十廿卅](?:${N})?)(?:[，,\\s（(]*(?:星期|週|禮拜).[）)]?)?$`),
  /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/,
];
const TIMES = [
  /^\d{1,2}[:：]\d{2}(?:\s*[ap]\.?m\.?)?$/i,
  new RegExp(`^(?:清晨|凌晨|早上|上午|中午|正午|午夜|下午|傍晚|晚上|深夜|夜裡)?${N}[點時](?:${N}分|半|整)?$`),
];
const BYLINE = /^by\s|(?:報導|報道|特稿|攝影?)$|^(?:本報)?記者/i;
const POSTSCRIPT = /^(?:p\.?\s?p?\.?s\b|附言|附註|又及|再啟)/i;
/** "Label: value". The colon of a time (9:05, 10：30) ends no label. */
const FIELD = /^(?![^：:]*(?<!\d)\d{1,2}[：:]\d{2}(?!\d))[^：:。，,]{1,14}[：:]\s*\S/;
const COLON = /[：:]/;
const CALL_END = /[,，:：]$/;
const KIN = "(?:友|父|母|爸|媽|兄|弟|哥|姊|姐|妹|子|女|兒|妻|夫|姪|叔|伯|舅|姑|姨|生|師|人)親?";
const TRULY = "[Tt]ruly|[Ee]ver|[Cc]ordially|[Ss]incerely|[Ff]aithfully|[Rr]espectfully|[Aa]ffectionately";
/** A closing with the name on its line, or a wish: it signs off, whatever mark it ends in. */
const SIGN_OFFS = [
  new RegExp(
    "^(?!.*\\b(?:is|are|was|were|will|has|have|had|came|went|to|ask)\\b)" +
      `(?:(?:[Vv]ery |[Mm]ost )?(?:${TRULY}) yours|${TRULY}|[Aa]s ever|[Aa]ll my love|[Yy]ours?|[Ll]ove|[Ww]ith|[Bb]est|[Kk]ind|[Ww]arm)\\b[^,.]*,` +
      "\\s+(?!I\\b)\\p{Lu}[^\\s,]*(?:,?\\s+(?:de |van |von )?\\p{Lu}[^\\s,]*){0,3}$",
    "u",
  ),
  /^(?:敬祝|謹祝|順頌|敬頌|祝(?!福的|融))[^我]*$/,
  new RegExp(`^(?:[你妳您]們?|(?:永遠|深)?愛[你妳您])[^，,。]*的[^，,。]*${KIN}(?:[，,][^，,。我了]{1,4}|[^，,。我了]{0,4}[敬謹]上)[。.]?$`),
];
/** The full stop of a sentence, inside or outside its quotes. A short "J. S.", "路西法。" or "敬禮！" may still sign a letter. */
const isSentence = (text: string) => !SIGN_OFFS.some((signOff) => signOff.test(text)) && (
  /[？?…][」』”"’'）)]*$/.test(text) ||
  (/[。.！!][」』”"’'）)]*$/.test(text) && (HAN.test(text) ? width(text) > 12 : /\S+\s+\S+\s+\S/.test(text) && /\s[a-z]/.test(text))));

const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;
const isText = (node: Node): node is Text => node.nodeType === Node.TEXT_NODE;
const textOf = (el: Element) => (el.textContent ?? "").trim();
const isP = (el: Element | undefined): el is Element => el?.tagName === "P" && !el.matches(WHOLE);
const isH = (el: Element | undefined): el is Element => !!el && /^H[1-6]$/.test(el.tagName) && !el.matches(WHOLE);
const isLine = (el: Element | undefined, max = 80): el is Element => isP(el) && !!textOf(el) && width(textOf(el)) <= max;
const isPicture = (el: Element) => isP(el) && !textOf(el) && !!el.querySelector("img") && !el.querySelector(CHIP);
const isDate = (el: Element) => isP(el) && DATES.some((date) => date.test(textOf(el)));
const isTime = (el: Element) => isP(el) && TIMES.some((time) => time.test(textOf(el)));
/** The whole line is one mark: *line* or **line**. */
const allIn = (el: Element, tags: string) => {
  const nodes = Array.from(el.childNodes).filter((node) => !isText(node) || !!node.data.trim());
  return isP(el) && nodes.length === 1 && isElement(nodes[0]) && nodes[0].matches(tags);
};
const ITALIC = "em, i";
const BOLD = "strong, b";

class Parts {
  readonly props = new Map<Element, PartProps>();
  of(el: Element) { return this.props.get(el)?.["data-part"]; }
  add(el: Element, more: PartProps) { this.props.set(el, { ...this.props.get(el), ...more }); }
  mark(el: Element | undefined, part: Part) { if (el) this.add(el, { "data-part": part }); }
  hasGap(el: Element) { return this.props.get(el)?.["data-gap"] !== undefined; }
  box(doc: Document, props: PartProps): Element {
    const el = doc.createElement("div");
    this.add(el, props);
    return el;
  }
}

/** Every child of the page becomes a block. Words that stand loose in it get a paragraph. */
function toBlocks(root: Element): void {
  let loose: Element | null = null;
  const take = (node: ChildNode) => {
    if (!loose) {
      loose = root.ownerDocument.createElement("p");
      node.before(loose);
    }
    loose.append(node);
  };
  const visit = (nodes: ChildNode[]) => {
    for (const node of nodes) {
      if (!isElement(node)) {
        if (!isText(node) || (!loose && !node.data.trim())) node.remove();
        else take(node);
      } else if (node.matches(KEPT) || (node.matches(WHOLE) && !node.matches("span")) || (node.matches(KEPT_INLINE) && node.querySelector(BLOCKS))) {
        loose = null;
      } else if (!node.matches(KEPT_INLINE) && (node.matches(BLOCKS) || node.querySelector(BLOCKS))) {
        const held = Array.from(node.childNodes);
        loose = null;
        node.replaceWith(...held);
        visit(held);
        loose = null;
      } else {
        take(node);
      }
    }
  };
  visit(Array.from(root.childNodes));
}

/** A line break and a new paragraph are the same: an import has the one, the editor the other. */
function splitLines(root: Element, parts: Parts): void {
  const doc = root.ownerDocument;
  const holds = (el: Element) => !!textOf(el) || el.querySelector(`img, ${CHIP}, ${WHOLE}`) !== null;
  let gap = false;
  const put = (el: Element) => {
    if (gap) parts.add(el, { "data-gap": "" });
    gap = false;
  };
  for (const block of Array.from(root.children)) {
    if (!isP(block)) { put(block); continue; }
    const lines = [doc.createElement("p")];
    for (const node of Array.from(block.childNodes)) {
      if (isElement(node) && node.tagName === "BR") lines.push(doc.createElement("p"));
      else lines.at(-1)!.append(node);
    }
    for (const line of lines) {
      if (holds(line)) {
        put(line);
        block.before(line);
      } else {
        gap = true;
      }
    }
    // A break at the very end of a line of words shows nothing.
    gap = !lines.some(holds);
    block.remove();
  }
}

/** How many blocks from `from` on are short lines without a part. */
function shortLines(blocks: readonly Element[], from: number, max: number, parts: Parts): number {
  let at = from;
  while (isLine(blocks[at], max) && !parts.of(blocks[at])) at++;
  return at - from;
}

function pictures(blocks: readonly Element[], parts: Parts): void {
  blocks.forEach((el, index) => {
    if (!isPicture(el)) return;
    parts.mark(el, "picture");
    const next = blocks[index + 1];
    if (isLine(next, 90) && !parts.hasGap(next)) parts.mark(next, "caption");
  });
}

/** Lines above the first heading are printed on the paper itself. */
function printedHead(blocks: readonly Element[], first: Part, rest: Part, parts: Parts): number {
  const heading = blocks.findIndex(isH);
  const above = blocks.slice(0, Math.max(heading, 0));
  if (above.every((el) => isLine(el, 60))) above.forEach((el, index) => parts.mark(el, index ? rest : first));
  return heading;
}

/** The first colon of a line, which is not one in a chip. */
function colonIn(line: Element): { text: Text; at: number } | null {
  const walker = line.ownerDocument.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    const at = text.parentElement?.closest(CHIP) ? -1 : text.data.search(COLON);
    if (at !== -1) return { text, at };
  }
  return null;
}

/** "Label: value": the two stand beside each other. */
function field(line: Element, parts: Parts): void {
  const colon = colonIn(line)!;
  const doc = line.ownerDocument;
  const [label, value] = [doc.createElement("span"), doc.createElement("span")];
  const range = doc.createRange();
  range.setStart(line, 0);
  range.setEnd(colon.text, colon.at + 1);
  label.append(range.extractContents());
  value.append(...Array.from(line.childNodes));
  line.append(label, value);
  parts.add(label, { "data-field-label": "" });
  parts.mark(line, "field");
}

/** The running text of a clipping. A few lines, or a whole book of them, are not to be read in two columns. */
function columns(blocks: readonly Element[], parts: Parts): void {
  if (blocks.length === 0) return;
  const length = blocks.reduce((sum, el) => sum + width(el.textContent ?? ""), 0);
  const box = parts.box(blocks[0].ownerDocument, { "data-columns": length > 600 && length < 5000 ? "2" : "1" });
  blocks[0].before(box);
  box.append(...blocks);
}

/** The blocks between two rules; `last` where no more come after them. */
type Dress = (blocks: readonly Element[], parts: Parts, last: boolean) => void;

const KINDS: Record<PaperKind, Dress> = {
  clipping(blocks, parts) {
    let at = printedHead(blocks, "masthead", "strip", parts);
    if (at !== -1 && blocks.slice(0, at).every((el) => parts.of(el))) {
      parts.mark(blocks[at++], "headline");
    } else {
      const lines = shortLines(blocks, 0, 80, parts);
      // Nothing but short lines is no story with a headline.
      if (lines === 0 || lines === blocks.length) return columns(blocks, parts);
      parts.mark(blocks[0], "headline");
      at = 1;
    }
    const isByline = (el: Element) => allIn(el, ITALIC) || BYLINE.test(textOf(el));
    const first = at;
    while (at < blocks.length && (isLine(blocks[at]) || isH(blocks[at])) && !parts.of(blocks[at])) at++;
    // Short lines that nothing follows are the story itself.
    if (at === blocks.length) for (at = first; at < blocks.length && isByline(blocks[at]);) at++;
    for (const el of blocks.slice(first, at)) parts.mark(el, isByline(el) ? "byline" : "deck");
    columns(blocks.slice(at), parts);
  },
  journal(blocks, parts) {
    for (const el of blocks) {
      if (isH(el) || isDate(el)) parts.mark(el, "date");
      else if (isTime(el)) parts.mark(el, "time");
    }
  },
  letter(blocks, parts, last) {
    let at = 0;
    if (isH(blocks[0])) {
      parts.mark(blocks[at++], "letterhead");
      for (; isLine(blocks[at], 60) && !parts.of(blocks[at]) && !isDate(blocks[at]) && !allIn(blocks[at], ITALIC) && !CALL_END.test(textOf(blocks[at])); at++) {
        parts.mark(blocks[at], "address");
      }
    }
    for (const el of blocks.slice(at, at + 5)) {
      if (!isLine(el, 40)) break;
      if (isDate(el) || allIn(el, ITALIC)) parts.mark(el, "date");
      else if (CALL_END.test(textOf(el))) { parts.mark(el, "greeting"); break; }
    }
    if (!last) return;
    let end = blocks.findIndex((el) => isP(el) && POSTSCRIPT.test(textOf(el)));
    if (end === -1) end = blocks.length;
    for (const el of blocks.slice(end)) if (isP(el) && !parts.of(el)) parts.mark(el, "postscript");
    let start = end;
    while (start > 0 && end - start < 4 && isLine(blocks[start - 1], 48) && !parts.of(blocks[start - 1]) && !isSentence(textOf(blocks[start - 1]))) start--;
    // A letter of short lines alone has no end that can be told from the rest.
    if (start === 0) return;
    const signed = blocks.slice(start, end);
    // A date under the name does not sign the letter.
    const name = signed.findLastIndex((el) => !isDate(el));
    signed.forEach((el, index) => parts.mark(el, index === name ? "signature" : "closing"));
  },
  note(blocks, parts) {
    if (isH(blocks[0])) parts.mark(blocks[0], "title");
  },
  typed(blocks, parts) {
    const heading = printedHead(blocks, "office", "office", parts);
    if (heading !== -1) parts.mark(blocks[heading], "title");
    parts.mark(blocks.find((el) => !parts.of(el) && isLine(el, 24) && allIn(el, BOLD)), "stamp");
    const isField = (el: Element | undefined) => isLine(el) && !parts.of(el) && FIELD.test(textOf(el)) && colonIn(el) !== null;
    for (let from = 0, to = 0; from < blocks.length; from = to + 1) {
      for (to = from; isField(blocks[to]);) to++;
      // One such line by itself is a sentence.
      if (to - from > 1) for (const line of blocks.slice(from, to)) field(line, parts);
    }
  },
  book(blocks, parts) {
    const heading = printedHead(blocks, "running", "running", parts);
    if (heading !== -1) parts.mark(blocks[heading], "chapter");
    // A plate: a picture with its words, or those alone.
    else if (blocks.length <= 2 && blocks.every((el) => isLine(el) || isPicture(el))) for (const el of blocks) if (!isPicture(el)) parts.mark(el, "caption");
  },
};

/**
 * Lays one side of a page out on its paper. `root` has the parsed page. Paragraphs are split at their line breaks and
 * neighbours are put in a box; no word is dropped, moved or changed, and a block that is nothing in particular stays an
 * ordinary one where it stands. What a block became is in `props`, so a page cannot say it of itself.
 */
export function dress(root: HTMLElement, kind: PaperKind): Dressed {
  const parts = new Parts();
  toBlocks(root);
  splitLines(root, parts);
  const text = (root.textContent ?? "").replace(/\s/g, "");
  const han = Array.from(text).filter((char) => HAN.test(char)).length;
  const newSheet = () => {
    const sheet = parts.box(root.ownerDocument, { "data-sheet": "" });
    root.append(sheet);
    return sheet;
  };

  // A table is the one thing that may be wider than the paper.
  for (const table of Array.from(root.querySelectorAll("table"))) {
    if (table.parentElement?.closest("table")) continue;
    const scroll = parts.box(root.ownerDocument, { ...parts.props.get(table), "data-scroll": "", tabIndex: 0 });
    parts.props.delete(table);
    table.replaceWith(scroll);
    scroll.append(table);
  }

  // A rule begins the next sheet of a letter, the next cutting on a clipping, and else a new passage.
  const passages: { rule: Element | null; blocks: Element[] }[] = [{ rule: null, blocks: [] }];
  for (const el of Array.from(root.children)) {
    if (el.tagName === "HR") passages.push({ rule: el, blocks: [] });
    else passages.at(-1)!.blocks.push(el);
  }
  const written = passages.filter(({ blocks }) => blocks.length > 0);
  const sheets = kind === "letter" && written.length > 1;

  let sheet = newSheet();
  for (const passage of passages) {
    const { rule, blocks } = passage;
    if (rule) {
      sheet.append(rule);
      if (sheets) parts.add(rule, { hidden: true });
      if (sheets && blocks.length > 0 && passage !== written[0]) sheet = newSheet();
    }
    sheet.append(...blocks);
    // A framed caption is never a headline or a date, even when it is long. The first
    // line beside the picture still opens the letter, clipping or journal.
    const prose = blocks.filter((block) => {
      const frame = pictureFrame(block);
      if (!frame) return true;
      parts.mark(frame.picture, "picture");
      parts.mark(frame.caption, "caption");
      return false;
    });
    pictures(prose, parts);
    KINDS[kind](prose, parts, passage === written.at(-1));
  }
  return { props: parts.props, script: han * 5 > text.length ? "han" : "latin" };
}
