// A page comment's mentions of PCs and NPCs (notes social): the body is plain text
// with tokens `@[<words>](page:<uuid>)`. The words are what was written when the mention was made;
// a reader who cannot read the page reads them as plain text. Shared, as the handout tokens are,
// by the web's comment thread and the bot's Discord notice card.

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const TOKEN = new RegExp(`@\\[([^\\]\\n]{1,100})\\]\\((?:page:(${UUID})|place:(${UUID}):([a-z0-9.-]{1,80}))\\)`, 'giu');
// The same three-part place id as a notebook's mention.
const PLACE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){2}$/;

export interface CommentMention {
  readonly pageId: string;
  /** The words written when the mention was made. */
  readonly label: string;
}

export type CommentSegment =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "mention"; readonly mention: CommentMention }
  | { readonly kind: "place"; readonly mention: { readonly label: string; readonly target: { readonly kind: "place"; readonly mapId: string; readonly placeId: string } } };

/** A comment's body as text and mentions, in order. Page ids are lower case. */
export function splitCommentBody(body: string): CommentSegment[] {
  const segments: CommentSegment[] = [];
  let at = 0;
  for (const match of body.matchAll(TOKEN)) {
    const [, label, pageId, mapId, placeId] = match;
    if (!pageId && !PLACE_ID.test(placeId)) continue;
    const start = match.index ?? 0;
    if (start > at) segments.push({ kind: "text", text: body.slice(at, start) });
    segments.push(pageId ? { kind: "mention", mention: { pageId: pageId.toLowerCase(), label } }
      : { kind: "place", mention: { label, target: { kind: "place", mapId: mapId.toLowerCase(), placeId } } });
    at = start + match[0].length;
  }
  if (at < body.length) segments.push({ kind: "text", text: body.slice(at) });
  return segments;
}

/** The distinct pages a comment mentions, in order of first appearance. */
export function commentMentionPageIds(body: string): string[] {
  return [...new Set(splitCommentBody(body).flatMap((segment) => (segment.kind === "mention" ? [segment.mention.pageId] : [])))];
}

/** A comment's body as a reader without links reads it: every token is `@` and its words. */
export function commentPlainText(body: string): string {
  return splitCommentBody(body)
    .map((segment) => (segment.kind === "text" ? segment.text : `@${segment.mention.label}`))
    .join("");
}
