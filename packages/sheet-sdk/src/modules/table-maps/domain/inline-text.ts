/**
 * The light Markdown of map entries and notes: emphasis (`*…*`) and code (`` `…` ``) spans, read as
 * plain text runs. Nothing else is interpreted, so a note can never inject markup.
 */
export type InlineSpan = { readonly kind: "text" | "em" | "code"; readonly text: string };

export function inlineSpans(source: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  const pattern = /\*([^*\n]+)\*|`([^`\n]+)`/g;
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index > last) spans.push({ kind: "text", text: source.slice(last, match.index) });
    spans.push(match[1] !== undefined ? { kind: "em", text: match[1] } : { kind: "code", text: match[2] });
    last = match.index + match[0].length;
  }
  if (last < source.length) spans.push({ kind: "text", text: source.slice(last) });
  return spans.filter((span) => span.text !== "");
}

/** Paragraphs of a note: blank lines split them; single line breaks stay inside one. */
export function paragraphs(source: string): string[] {
  return source.split(/\n\s*\n/).map((part) => part.trim()).filter((part) => part !== "");
}
