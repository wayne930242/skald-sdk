import { useMemo, useRef } from "react";
import { isPaper, type PaperKind } from "@skald/sheet-sdk/modules/notebooks/domain/page-paper";
import { PageFaces } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/page-faces";
import { PlainPaper } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/plain-paper";
import { TurnButton } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/turn-button";
import { usePageTurn } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/use-page-turn";

/** The picture above the front's text. */
export interface HandoutPicture {
  src: string;
  width: number;
  height: number;
  caption?: string;
}

/**
 * The page an import makes of a side: one paragraph with its line breaks. The words go in as text, so none is markup.
 * A rule parts a picture from them, so that a paper still finds the headline or the date in the first line.
 */
function pageOf(text: string, picture?: HandoutPicture): HTMLElement {
  const page = document.createElement("div");
  if (picture) {
    page.appendChild(document.createElement("p")).append(document.createElement("img"));
    if (picture.caption) page.appendChild(document.createElement("p")).append(picture.caption);
    page.append(document.createElement("hr"));
  }
  const words = page.appendChild(document.createElement("p"));
  text.split(/\r\n?|\n/).forEach((line, index) => {
    if (index > 0) words.append(document.createElement("br"));
    words.append(line);
  });
  return page;
}

interface SideProps {
  text: string;
  title: string;
  picture?: HandoutPicture;
}

function PaperSide({ text, title, picture, kind }: SideProps & { kind: PaperKind }) {
  const body = useMemo(() => pageOf(text, picture), [text, picture]);
  const draw = useMemo(() => picture && ((_: HTMLImageElement, key: number) => <Picture key={key} title={title} picture={picture} />), [title, picture]);
  // In a box of its own, as a page is in Skald: papers that stand side by side keep a gap.
  return <div><PlainPaper body={body} kind={kind} picture={draw} /></div>;
}

function Picture({ title, picture: { src, width, height, caption } }: { title: string; picture: HandoutPicture }) {
  // eslint-disable-next-line @next/next/no-img-element -- a file of the local draft
  return <img src={src} alt={caption ?? title} width={width} height={height} className="h-auto max-w-full" />;
}

function Side({ style, ...side }: SideProps & { style?: string }) {
  if (style !== undefined && isPaper(style)) return <PaperSide {...side} kind={style} />;
  const { text, title, picture } = side;
  return (
    <div className="space-y-3 [overflow-wrap:anywhere] text-muted-foreground">
      {picture && <>
        <Picture title={title} picture={picture} />
        {picture.caption && <p>{picture.caption}</p>}
        <hr />
      </>}
      <p className="whitespace-pre-wrap">{text}</p>
    </div>
  );
}

export interface HandoutProps {
  title: string;
  body: string;
  back?: string;
  /** A paper; without one, or with one that is not known here, the page is a plain one. */
  style?: string;
  picture?: HandoutPicture;
}

/** A handout as the player who gets it sees it: one side at a time, on its paper. */
export function Handout({ title, body, back, style, picture }: HandoutProps) {
  const { side, turn } = usePageTurn(back !== undefined);
  const shown = useRef<HTMLDivElement>(null);
  return (
    <div role="group" aria-label={title}>
      <PageFaces front={<Side title={title} text={body} style={style} picture={picture} />}
        back={back === undefined ? null : <Side title={title} text={back} style={style} />}
        side={side} shown={shown}>
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2 print:hidden">
          <TurnButton side={side} onTurn={() => turn(shown)} look="outline" />
        </div>
      </PageFaces>
    </div>
  );
}
