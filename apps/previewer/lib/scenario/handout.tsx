import { useMemo, useRef } from "react";
import { isPaper, type PaperKind } from "@skald/sheet-sdk/modules/notebooks/domain/page-paper";
import { PageFaces } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/page-faces";
import { PlainPaper } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/plain-paper";
import { TurnButton } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/turn-button";
import { usePageTurn } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/use-page-turn";

/** The page an import makes of a side: one paragraph with its line breaks. The words go in as text, so none is markup. */
function pageOf(text: string): HTMLElement {
  const page = document.createElement("div");
  const words = page.appendChild(document.createElement("p"));
  text.split(/\r\n?|\n/).forEach((line, index) => {
    if (index > 0) words.append(document.createElement("br"));
    words.append(line);
  });
  return page;
}

function PaperSide({ text, kind }: { text: string; kind: PaperKind }) {
  const body = useMemo(() => pageOf(text), [text]);
  // In a box of its own, as a page is in Skald: papers that stand side by side keep a gap.
  return <div><PlainPaper body={body} kind={kind} /></div>;
}

function Side({ text, style }: { text: string; style?: string }) {
  if (style !== undefined && isPaper(style)) return <PaperSide text={text} kind={style} />;
  return <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-muted-foreground">{text}</p>;
}

export interface HandoutProps {
  title: string;
  body: string;
  back?: string;
  /** A paper; without one, or with one that is not known here, the page is a plain one. */
  style?: string;
}

/** A handout as the player who gets it sees it: one side at a time, on its paper. */
export function Handout({ title, body, back, style }: HandoutProps) {
  const { side, turn } = usePageTurn(back !== undefined);
  const shown = useRef<HTMLDivElement>(null);
  return (
    <div role="group" aria-label={title}>
      <PageFaces front={<Side text={body} style={style} />} back={back === undefined ? null : <Side text={back} style={style} />}
        side={side} shown={shown}>
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2 print:hidden">
          <TurnButton side={side} onTurn={() => turn(shown)} look="outline" />
        </div>
      </PageFaces>
    </div>
  );
}
