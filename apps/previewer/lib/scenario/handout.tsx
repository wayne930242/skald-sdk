import { useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { isPaper } from "@skald/sheet-sdk/modules/notebooks/domain/page-paper";
import { PageFaces } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/page-faces";
import { PlainPaper } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/plain-paper";
import { TurnButton } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/turn-button";
import { usePageTurn } from "@skald/sheet-sdk/modules/notebooks/ui/renderers/use-page-turn";
import type { HandoutLayout } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";

export interface HandoutPicture extends HandoutLayout {
  src: string;
  width: number;
  height: number;
  caption?: string;
}

const defaultWidth = (align: HandoutLayout["imageAlign"]) => align === "left" || align === "right" ? 40 : 100;

/** Build the same front as an import in an inert document. Only a top-level rule starts another sheet of a letter. */
export function pageOf(text: string, title: string, picture?: HandoutPicture): HTMLElement {
  const doc = document.implementation.createHTMLDocument("");
  const page = doc.createElement("div");
  if (picture) {
    const { imageWidth, imageAlign, caption, src } = picture;
    const frame = imageWidth === undefined && imageAlign === undefined ? page : page.appendChild(doc.createElement("div"));
    const image = frame.appendChild(doc.createElement("p")).appendChild(doc.createElement("img"));
    image.setAttribute("src", src);
    image.alt = (caption ?? title).replace(/\r\n?|\n/g, " ");
    if (frame !== page) {
      image.setAttribute("width", `${imageWidth ?? defaultWidth(imageAlign)}%`);
      image.setAttribute("align", imageAlign ?? "center");
    }
    if (caption) frame.appendChild(doc.createElement("p")).append(caption);
    (imageAlign === "left" || imageAlign === "right" ? frame : page).append(doc.createElement("hr"));
  }
  const words = page.appendChild(doc.createElement("p"));
  text.split(/\r\n?|\n/).forEach((line, index) => {
    if (index > 0) words.append(doc.createElement("br"));
    words.append(line);
  });
  return page;
}

interface SideProps {
  text: string;
  title: string;
  style?: string;
  picture?: HandoutPicture;
}

function Side({ text, title, picture, style }: SideProps) {
  const body = useMemo(() => pageOf(text, title, picture), [text, title, picture]);
  const draw = useMemo(() => picture && ((image: HTMLImageElement, key: number) => (
    // eslint-disable-next-line @next/next/no-img-element -- a file of the local draft
    <img key={key} src={picture.src} alt={image.alt} width={picture.width} height={picture.height} className="h-auto max-w-full" />
  )), [picture]);
  const kind = style !== undefined && isPaper(style) ? style : undefined;
  return <div className={kind ? undefined : "[overflow-wrap:anywhere] whitespace-pre-wrap text-muted-foreground [&>div]:space-y-3"}>
    <PlainPaper body={body} kind={kind} picture={draw} />
  </div>;
}

interface Editable {
  dir: string;
  handout: string;
  manifest: string;
}

function LayoutEditor({ edit, picture, close, ...side }: SideProps & { edit: Editable; picture: HandoutPicture; close: () => void }) {
  const t = useTranslations("previewer.picture");
  const [was] = useState(edit.manifest);
  const [width, setWidth] = useState(String(picture.imageWidth ?? ""));
  const [imageAlign, setAlign] = useState(picture.imageAlign);
  const [problem, setProblem] = useState<"changed" | "failed">();
  const [saving, setSaving] = useState(false);
  const valid = !width || (Number.isInteger(Number(width)) && Number(width) >= 20 && Number(width) <= 100);
  const layout = { imageWidth: width && valid ? Number(width) : undefined, imageAlign };
  const changed = was !== edit.manifest;
  const save = async () => {
    setSaving(true);
    const response = await fetch("/api/handout-layout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dir: edit.dir, handout: edit.handout, was, layout }),
    }).catch(() => null);
    setSaving(false);
    if (response?.ok) close();
    else setProblem(response?.status === 409 ? "changed" : "failed");
  };
  return <>
    <DialogHeader>
      <DialogTitle>{t("title", { title: side.title })}</DialogTitle>
      <DialogDescription>{t("how")}</DialogDescription>
    </DialogHeader>
    <fieldset disabled={saving} className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">{t("width")}
        <Input type="number" min={20} max={100} step={1} className="w-24" placeholder={String(defaultWidth(imageAlign))}
          value={width} aria-invalid={!valid} onChange={(event) => setWidth(event.target.value)} />
      </label>
      <ToggleGroup type="single" variant="outline" aria-label={t("position")} value={imageAlign ?? "center"}
        onValueChange={(value) => { if (value === "left" || value === "center" || value === "right") setAlign(value); }}>
        {(["left", "center", "right"] as const).map((pos) => <ToggleGroupItem key={pos} value={pos}>{t(pos)}</ToggleGroupItem>)}
      </ToggleGroup>
      <Button variant="outline" size="sm" onClick={() => { setWidth(""); setAlign(undefined); }}>{t("reset")}</Button>
    </fieldset>
    <Side {...side} picture={{ ...picture, ...layout }} />
    <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
      {(changed || problem || !valid) && <p role="alert" className="me-auto text-destructive">{t(changed ? "changed" : problem ?? "invalid")}</p>}
      <Button variant="outline" onClick={close}>{t("cancel")}</Button>
      <Button onClick={save} disabled={saving || changed || !valid || problem === "changed"}>{t("save")}</Button>
    </div>
  </>;
}

function EditLayout(props: SideProps & { edit: Editable; picture: HandoutPicture }) {
  const t = useTranslations("previewer.picture");
  const [editing, setEditing] = useState(false);
  return <>
    <Button size="sm" variant="outline" className="mb-2" onClick={() => setEditing(true)}>{t("edit")}</Button>
    <Dialog open={editing} onOpenChange={setEditing}>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
        <LayoutEditor {...props} close={() => setEditing(false)} />
      </DialogContent>
    </Dialog>
  </>;
}

export interface HandoutProps {
  title: string;
  body: string;
  back?: string;
  style?: string;
  picture?: HandoutPicture;
  edit?: Editable;
}

/** A handout as the player who gets it sees it: one side at a time, on its paper. */
export function Handout({ title, body, back, style, picture, edit }: HandoutProps) {
  const { side, turn } = usePageTurn(back !== undefined);
  const shown = useRef<HTMLDivElement>(null);
  return (
    <div role="group" aria-label={title}>
      {edit && picture && <EditLayout edit={edit} title={title} text={body} style={style} picture={picture} />}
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
