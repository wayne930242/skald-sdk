import { CircleQuestionMark, Coins, Eye, Flag, House, MapPin, MessageCircleMore, Skull, Star, Users, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { Textarea } from "@skald/sheet-sdk/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { SCENARIO_LIMITS } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { SCENARIO_MARKER_ICONS, type ScenarioImportItem, type ScenarioMarker } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import type { Locale } from "../systems";

/** The table map's own pictures for its marker names. */
const ICONS: Readonly<Record<(typeof SCENARIO_MARKER_ICONS)[number], LucideIcon>> = {
  pin: MapPin, skull: Skull, coins: Coins, eye: Eye, flag: Flag, home: House, users: Users, star: Star,
  unknown: CircleQuestionMark, rumor: MessageCircleMore,
};

type Point = ScenarioMarker["at"];
const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value * 10) / 10));
const STEP = 0.5;
const MOVES: Readonly<Record<string, Point>> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

interface MarkedImageProps {
  src: string;
  alt: string;
  markers: readonly ScenarioMarker[];
  locale: Locale;
  /** With these the markers can be chosen and moved, and a press on the picture adds one. */
  edit?: { chosen?: string; choose: (key: string) => void; move: (key: string, at: Point) => void; add: (at: Point) => void };
}

function MarkedImage({ src, alt, markers, locale, edit }: MarkedImageProps) {
  const t = useTranslations("previewer.map");
  const frame = useRef<HTMLDivElement>(null);
  const pointAt = (event: { clientX: number; clientY: number }): Point => {
    const { left, top, width, height } = frame.current!.getBoundingClientRect();
    return [clamp((event.clientX - left) / width * 100), clamp((event.clientY - top) / height * 100)];
  };
  const drag = (key: string) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      edit!.choose(key);
    },
    onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId) && (event.movementX || event.movementY)) edit!.move(key, pointAt(event));
    },
  });
  return (
    <div ref={frame} className="relative w-fit max-w-full select-none">
      {/* eslint-disable-next-line @next/next/no-img-element -- a file of the local draft */}
      <img src={src} alt={alt} draggable={false} className={edit ? "block h-auto max-h-[70dvh] max-w-full cursor-crosshair" : "block h-auto max-w-full"}
        onClick={edit && ((event) => edit.add(pointAt(event)))} />
      {markers.map((marker) => {
        const { key, at, icon = "pin", visibility = "gm", locales } = marker;
        const Icon = ICONS[icon];
        const label = locales[locale]?.label || t("unnamed");
        const look = `absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border-2 bg-card p-1 text-xs text-foreground shadow ${visibility === "gm" ? "border-dashed border-foreground" : "border-primary"}`;
        const place = { left: `${at[0]}%`, top: `${at[1]}%` };
        const inside = <><Icon aria-hidden className="size-4" /><span className={edit && edit.chosen !== key ? "sr-only" : "max-w-32 truncate pe-1"}>{label}</span>
          {visibility === "gm" && <span className="sr-only">{t("gmOnly")}</span>}</>;
        if (!edit) return <span key={key} className={look} style={place}>{inside}</span>;
        return (
          <button key={key} type="button" style={place} aria-pressed={edit.chosen === key}
            className={`${look} cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground`}
            onFocus={() => edit.choose(key)} {...drag(key)}
            onKeyDown={(event: KeyboardEvent) => {
              const step = MOVES[event.key];
              if (!step) return;
              event.preventDefault();
              edit.move(key, [clamp(at[0] + step[0]), clamp(at[1] + step[1])]);
            }}>
            {inside}
          </button>
        );
      })}
    </div>
  );
}

/** A short name for a new marker that no other has. The author may rename it in the file. */
function newKey(markers: readonly ScenarioMarker[]): string {
  const taken = new Set(markers.map(({ key }) => key));
  let n = markers.length + 1;
  while (taken.has(`place-${n}`)) n++;
  return `place-${n}`;
}

/**
 * Without the empty fields and outer spaces that a form leaves, which the file must not have. Text that says the same
 * as the file stays as the file has it: a note written over several lines ends in a line break.
 */
const tidy = (markers: readonly ScenarioMarker[], was: readonly ScenarioMarker[]): ScenarioMarker[] => markers.map((marker) => {
  const before = was.find(({ key }) => key === marker.key)?.locales;
  const own = (text: string, old?: string) => old?.trim() === text.trim() ? old : text.trim();
  return {
    ...marker,
    locales: Object.fromEntries(Object.entries(marker.locales).map(([locale, { label, note }]) => {
      const old = before?.[locale as Locale];
      return [locale, { label: own(label, old?.label), ...(note?.trim() ? { note: own(note, old?.note) } : {}) }];
    })),
  };
});

type MapItem = Extract<ScenarioImportItem, { kind: "map" }>;

interface EditorProps {
  dir: string;
  item: MapItem;
  src: string;
  locale: Locale;
  locales: readonly Locale[];
  close: () => void;
}

function Editor({ dir, item, src, locale, locales, close }: EditorProps) {
  const t = useTranslations("previewer.map");
  const names = useTranslations("previewer.scenario.languages");
  const [was] = useState(item.markers ?? []);
  const [markers, setMarkers] = useState<ScenarioMarker[]>(was);
  const [chosen, setChosen] = useState<string>();
  /** Only a new place takes the author to its name: from any other, the arrow keys move it. */
  const [added, setAdded] = useState<string>();
  const [problem, setProblem] = useState<"changed" | "failed">();
  const [saving, setSaving] = useState(false);
  const marker = markers.find(({ key }) => key === chosen);
  const change = (key: string, next: Partial<ScenarioMarker>) =>
    setMarkers((all) => all.map((one) => one.key === key ? { ...one, ...next } : one));
  const write = (lang: Locale, field: "label" | "note", value: string) =>
    change(marker!.key, { locales: { ...marker!.locales, [lang]: { ...marker!.locales[lang], label: marker!.locales[lang]?.label ?? "", [field]: value } } });
  const add = (at: Point) => {
    if (markers.length >= SCENARIO_LIMITS.mapMarkers) return;
    const key = newKey(markers);
    setMarkers([...markers, { key, at, locales: Object.fromEntries(locales.map((lang) => [lang, { label: "" }])) }]);
    setChosen(key);
    setAdded(key);
  };
  const next = tidy(markers, was);
  const unnamed = next.some(({ locales: texts }) => locales.some((lang) => !texts[lang]?.label));
  const halfNoted = next.some(({ locales: texts }) => new Set(locales.map((lang) => !!texts[lang]?.note)).size > 1);
  const save = async () => {
    setSaving(true);
    const response = await fetch("/api/map-markers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dir, map: item.key, was, markers: next }),
    }).catch(() => null);
    setSaving(false);
    if (response?.ok) close();
    else setProblem(response?.status === 409 ? "changed" : "failed");
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("editTitle", { title: item.locales[locale]?.title ?? item.key })}</DialogTitle>
        <DialogDescription>{t("how")}</DialogDescription>
      </DialogHeader>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <MarkedImage src={src} alt={item.locales[locale]?.title ?? item.key} markers={markers} locale={locale}
          edit={{ chosen, choose: setChosen, move: (key, at) => change(key, { at }), add }} />
        {marker ? (
          <fieldset className="space-y-3 text-sm">
            <legend className="mb-2 font-semibold">{marker.locales[locale]?.label || t("unnamed")} <code className="font-normal text-muted-foreground">{marker.key} · {marker.at.join(", ")}</code></legend>
            {locales.map((lang) => (
              <div key={lang} className="space-y-1" lang={lang}>
                <label className="block">{t("label", { language: names(lang) })}
                  <Input autoFocus={added === marker.key && lang === locales[0]} key={`${marker.key}-label`} value={marker.locales[lang]?.label ?? ""} maxLength={SCENARIO_LIMITS.markerLabel}
                    onChange={(event) => write(lang, "label", event.target.value)} />
                </label>
                <label className="block">{t("note", { language: names(lang) })}
                  <Textarea rows={2} value={marker.locales[lang]?.note ?? ""} maxLength={SCENARIO_LIMITS.markerNote}
                    onChange={(event) => write(lang, "note", event.target.value)} />
                </label>
              </div>
            ))}
            <ToggleGroup type="single" variant="outline" className="flex-wrap justify-start" aria-label={t("icon")} value={marker.icon ?? "pin"}
              onValueChange={(value) => { const icon = SCENARIO_MARKER_ICONS.find((name) => name === value); if (icon) change(marker.key, { icon }); }}>
              {SCENARIO_MARKER_ICONS.map((name) => {
                const Icon = ICONS[name];
                return <ToggleGroupItem key={name} value={name} aria-label={t(`icons.${name}`)} title={t(`icons.${name}`)}><Icon aria-hidden /></ToggleGroupItem>;
              })}
            </ToggleGroup>
            <ToggleGroup type="single" variant="outline" aria-label={t("visibility")} value={marker.visibility ?? "gm"}
              onValueChange={(value) => { if (value === "gm" || value === "public") change(marker.key, { visibility: value }); }}>
              <ToggleGroupItem value="gm">{t("gmOnly")}</ToggleGroupItem>
              <ToggleGroupItem value="public">{t("public")}</ToggleGroupItem>
            </ToggleGroup>
            <Button size="sm" variant="outline" onClick={() => { setMarkers(markers.filter(({ key }) => key !== marker.key)); setChosen(undefined); }}>{t("remove")}</Button>
          </fieldset>
        ) : <p className="text-sm text-muted-foreground">{t("choose")}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
        {problem && <p role="alert" className="me-auto text-destructive">{t(problem)}</p>}
        {!problem && (unnamed || halfNoted) && <p className="me-auto">{t(unnamed ? "nameAll" : "noteAll")}</p>}
        <Button variant="outline" onClick={close}>{t("cancel")}</Button>
        <Button onClick={save} disabled={saving || unnamed || halfNoted}>{t("save")}</Button>
      </div>
    </>
  );
}

/** A map of the import list with its markers. `dir`: the author's own folder, where markers can be set and saved. */
export function MapView({ dir, item, src, locale, locales }: Omit<EditorProps, "close" | "dir"> & { dir?: string }) {
  const t = useTranslations("previewer.map");
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <MarkedImage src={src} alt={item.locales[locale]!.title} markers={item.markers ?? []} locale={locale} />
      {!!item.markers?.length && <p className="text-muted-foreground">{t("legend")}</p>}
      {dir !== undefined && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{t("edit")}</Button>}
      {dir !== undefined && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent size="page" className="max-h-[95dvh] overflow-y-auto">
            <Editor dir={dir} item={item} src={src} locale={locale} locales={locales} close={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
