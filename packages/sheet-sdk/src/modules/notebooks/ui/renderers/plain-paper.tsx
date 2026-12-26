import { createElement, useMemo, type ReactNode } from "react";
import type { PaperKind } from "../../domain/page-paper";
import { dress, type Dressed } from "./dress";
import { Paper } from "./paper";
import { pictureFrame } from "../../domain/picture-frame";

type DrawPicture = (image: HTMLImageElement, key: number) => ReactNode;

/** An element is drawn as its name and its part. Of its own attributes only the first number of a list is kept. */
function draw(parent: Element, parts: Dressed["props"], picture: DrawPicture | undefined): ReactNode[] {
  return Array.from(parent.childNodes, (node, key) => {
    if (!(node instanceof HTMLElement)) return node.textContent;
    if (node instanceof HTMLImageElement) return picture?.(node, key);
    const start = node instanceof HTMLOListElement && node.start !== 1 ? { start: node.start } : undefined;
    return createElement(node.tagName.toLowerCase(), { key, ...start, ...pictureFrame(node)?.props, ...parts.get(node) }, ...draw(node, parts, picture));
  });
}

export interface PlainPaperProps {
  /** One side of a page, in elements that the caller made itself: never the parsed markup of a page. */
  body: HTMLElement;
  kind?: PaperKind;
  /** Without it no picture is drawn. */
  picture?: DrawPicture;
}

/** One side of a page on the paper of its kind, as the notes have it, without chips, links or tools. */
export function PlainPaper({ body, kind, picture }: PlainPaperProps) {
  const { script, content } = useMemo(() => {
    // Laid out in a copy: dress takes the tree apart.
    const root = body.cloneNode(true) as HTMLElement;
    if (!kind) return { content: draw(root, new Map(), picture), script: undefined };
    const { props, script } = dress(root, kind);
    return { script, content: draw(root, props, picture) };
  }, [body, kind, picture]);
  return kind ? <Paper kind={kind} script={script}>{content}</Paper> : <div className="flow-root">{content}</div>;
}
