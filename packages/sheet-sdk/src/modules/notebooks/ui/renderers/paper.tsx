import { lazy, Suspense, type ReactNode } from "react";
import type { PaperKind } from "../../domain/page-paper";
import type { Dressed } from "./dress";
import "./paper.css";

// The handwriting and the typewriter are more than a hundred faces, each for some of the characters. They come with the
// first paper that is drawn; until then, and where they do not come at all, the text stands in the faces after them.
const PaperFonts = lazy(() => import("./paper-fonts").catch(() => ({ default: () => null })));

/** A paper of the story with one side of a page on it. `script` is unknown until the page is read. */
export function Paper({ kind, script, children }: { kind: PaperKind; script: Dressed["script"] | undefined; children: ReactNode }) {
  return (
    <div data-desk="">
      {script && <Suspense fallback={null}><PaperFonts /></Suspense>}
      <div data-page-paper={kind} data-script={script}>{children}</div>
    </div>
  );
}
