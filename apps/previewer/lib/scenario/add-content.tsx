import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@skald/sheet-sdk/components/ui/dialog";
import { FieldSelect, FieldSelectItem, FieldSelectTrigger } from "@skald/sheet-sdk/components/ui/field-select";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { SelectContent, SelectValue } from "@skald/sheet-sdk/components/ui/select";
import { Textarea } from "@skald/sheet-sdk/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { SCENARIO_LIMITS } from "@skald/sheet-sdk/modules/scenarios/domain/document";
import { HANDOUT_STYLES } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import type { Locale } from "../systems";
import { FIELDS, make, NEW_KINDS, others, ranges, type Field, type Form, type NewKind, type Person } from "./new-content";
import type { Draft } from "./trial";

const DICE = ["6", "8", "10", "12", "20", "100", "d66"] as const;

/** A short ID that nothing else has. The author may type another. */
function freeKey(kind: NewKind, taken: ReadonlySet<string>): string {
  let n = 1;
  while (taken.has(`${kind}-${n}`)) n++;
  return `${kind}-${n}`;
}

function peopleOf({ document, meta }: Draft): Person[] {
  const listed = new Set(document.inventory?.filter(({ kind }) => kind === "npc").map(({ key }) => key));
  const npcs = document.locales[document.defaultLocale]!.npcs;
  return Object.keys(npcs).filter((id) => npcs[id].role !== "pregen").map((id) => ({
    id, listed: listed.has(id), count: 0, hidden: false,
    names: Object.fromEntries(meta.locales.map((locale) => [locale, document.locales[locale]?.npcs[id]?.name])),
  }));
}

function AddForm({ dir, draft, locale, close }: { dir: string; draft: Draft; locale: Locale; close: () => void }) {
  const t = useTranslations("previewer.add");
  const s = useTranslations("previewer.scenario");
  const { document, meta } = draft;
  const taken = new Set([...(document.inventory ?? []).map(({ key }) => key), ...Object.keys(document.locales[document.defaultLocale]!.npcs)]);
  const [form, setForm] = useState<Form>(() => ({
    kind: "handout", key: freeKey("handout", taken), texts: {}, style: "", image: "", creature: false, die: 6, people: peopleOf(draft),
  }));
  const [failed, setFailed] = useState<"changed" | "failed">();
  const [saving, setSaving] = useState(false);
  const change = (next: Partial<Form>) => setForm((last) => ({ ...last, ...next }));
  const write = (lang: Locale, field: Field, value: string) =>
    change({ texts: { ...form.texts, [lang]: { ...form.texts[lang], [field]: value } } });
  const person = (id: string, next: Partial<Person>) => change({ people: form.people.map((one) => one.id === id ? { ...one, ...next } : one) });
  const { kind, die } = form;
  const made = make(form, meta.locales, taken);
  const problem = "problem" in made ? made.problem : undefined;
  const results = (form.texts[locale]?.lines ?? "").split("\n").filter((line) => line.trim());
  const spread = kind === "roll-table" ? ranges(die, results.length) : [];
  const save = async () => {
    setSaving(true);
    const response = await fetch("/api/scenario-add", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dir, ...made }),
    }).catch(() => null);
    setSaving(false);
    if (response?.ok) close();
    else setFailed(response?.status === 409 ? "changed" : "failed");
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("how")}</DialogDescription>
      </DialogHeader>
      <ToggleGroup type="single" variant="outline" spacing={1} className="flex-wrap justify-start" aria-label={s("kind")} value={kind}
        onValueChange={(value) => {
          const next = NEW_KINDS.find((one) => one === value);
          if (next) change({ kind: next, key: form.key === freeKey(kind, taken) ? freeKey(next, taken) : form.key });
        }}>
        {NEW_KINDS.map((one) => <ToggleGroupItem key={one} value={one}>{s(`kinds.${one}`)}</ToggleGroupItem>)}
      </ToggleGroup>
      <div className="space-y-4 text-sm">
        {meta.locales.map((lang) => (
          <fieldset key={lang} className="space-y-2">
            <legend className="mb-1 font-semibold">{s(`languages.${lang}`)}</legend>
            {FIELDS[kind].map(({ field, optional, long }) => {
              const name = kind === "npc" && field === "title" ? "name" : field === "lines" ? `lines.${kind as "deck"}` as const : field;
              const props = {
                lang, value: form.texts[lang]?.[field] ?? "",
                onChange: (event: { target: { value: string } }) => write(lang, field, event.target.value),
              };
              return <label key={field} className="block">{t(`fields.${name}`)}{optional && ` ${t("optional")}`}
                {long ? <Textarea rows={field === "lines" ? 6 : 3} {...props} /> : <Input {...props} />}
              </label>;
            })}
          </fieldset>
        ))}
        {kind === "handout" && (
          <div className="flex flex-wrap gap-4">
            <div>{t("style")}
              <FieldSelect value={form.style} onValueChange={(style) => change({ style })}>
                <FieldSelectTrigger aria-label={t("style")}><SelectValue /></FieldSelectTrigger>
                <SelectContent>
                  <FieldSelectItem value="">{t("styles.plain")}</FieldSelectItem>
                  {HANDOUT_STYLES.map((style) => <FieldSelectItem key={style} value={style}>{t(`styles.${style}`)}</FieldSelectItem>)}
                </SelectContent>
              </FieldSelect>
            </div>
            {Object.keys(document.images).length > 0 && (
              <div>{t("image")}
                <FieldSelect value={form.image} onValueChange={(image) => change({ image })}>
                  <FieldSelectTrigger aria-label={t("image")}><SelectValue /></FieldSelectTrigger>
                  <SelectContent>
                    <FieldSelectItem value="">{t("noImage")}</FieldSelectItem>
                    {Object.keys(document.images).map((image) => <FieldSelectItem key={image} value={`images/${image}`}>{image}</FieldSelectItem>)}
                  </SelectContent>
                </FieldSelect>
              </div>
            )}
          </div>
        )}
        {kind === "npc" && (
          <label className="flex items-center gap-2">
            <Checkbox checked={form.creature} onCheckedChange={(checked) => change({ creature: checked === true })} />{t("creature")}
          </label>
        )}
        {kind === "roll-table" && (
          <div className="space-y-2">
            <ToggleGroup type="single" variant="outline" spacing={1} className="flex-wrap justify-start" aria-label={t("die")} value={String(die)}
              onValueChange={(value) => { if (value) change({ die: value === "d66" ? value : Number(value) }); }}>
              {DICE.map((one) => <ToggleGroupItem key={one} value={one}>{one === "d66" ? one : `d${one}`}</ToggleGroupItem>)}
            </ToggleGroup>
            {spread.length > 0 && (
              <ul aria-label={t("results")} className="text-muted-foreground">
                {spread.map(({ min, max }, index) => <li key={min}><span className="tabular-nums">{min === max ? min : `${min}–${max}`}</span> {results[index]}</li>)}
              </ul>
            )}
          </div>
        )}
        {kind === "encounter" && results.length > 0 && (
          <ul aria-label={t("others")} className="text-muted-foreground">
            {results.map(others).map(({ name, count }, index) => <li key={index}><span className="tabular-nums">{count} ×</span> {name}</li>)}
          </ul>
        )}
        {kind === "encounter" && form.people.length > 0 && (
          <ul className="space-y-2" aria-label={t("people")}>
            {form.people.map(({ id, names, count, hidden }) => {
              const name = names[locale] ?? id;
              return <li key={id} className="flex flex-wrap items-center gap-3">
                <Input type="number" min={0} max={SCENARIO_LIMITS.participantCount} className="w-20" aria-label={t("count", { name })} value={count}
                  onChange={({ target: { value } }) => person(id, { count: Math.min(SCENARIO_LIMITS.participantCount, Math.max(0, Math.trunc(Number(value)) || 0)) })} />
                <span className="min-w-32">{name}</span>
                <label className="flex items-center gap-2">
                  <Checkbox checked={hidden} onCheckedChange={(checked) => person(id, { hidden: checked === true })} aria-label={t("hiddenFor", { name })} />{t("hidden")}
                </label>
              </li>;
            })}
          </ul>
        )}
        <label className="block">{t("id")}
          <Input className="font-mono" value={form.key} onChange={({ target: { value } }) => change({ key: value.trim() })} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
        {failed ? <p role="alert" className="me-auto text-destructive">{t(failed)}</p> : problem && <p className="me-auto">{t(`problems.${problem}`)}</p>}
        <Button variant="outline" onClick={close}>{t("cancel")}</Button>
        <Button onClick={save} disabled={saving || !!problem}>{t("save")}</Button>
      </div>
    </>
  );
}

/** Adds an entry or an NPC to the author's own folder. The page then shows it as it does any saved change. */
export function AddContent(props: { dir: string; draft: Draft; locale: Locale }) {
  const t = useTranslations("previewer.add");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm">{t("open")}</Button></DialogTrigger>
      <DialogContent size="page" className="max-h-[95dvh] overflow-y-auto">
        <AddForm {...props} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
