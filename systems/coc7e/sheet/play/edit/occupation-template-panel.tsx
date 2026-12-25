"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { AlertTriangle, Briefcase, Check, Circle, Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { SelectOption } from "@skald/types/schema";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { normalizeCoc7eSkillIds } from "@skald/system-coc7e/public/skill-id-normalization";
import { getCoc7eFamilyMessages } from "@skald/system-coc7e/public/family-messages";
import { eraUsesOccupation } from "../../../domain/constants";
import { COC_PLAY_PATHS as paths } from "../../../domain/play/paths";
import { setOccupationMarks } from "../../../domain/play/occupation-marks";
import {
  applyOccupationTemplate,
  compareOccupationTemplate,
  describeSkillPointFormula,
  pendingFixedSkills,
  pointsAboveBase,
  unmarkedWithOccupationPoints,
  type FixedSkillEntry,
  type OccupationChoice,
  type TemplateRow,
  type TemplateSkills,
} from "../../../domain/play/occupation-template";
import type { AllocatedSkill } from "../../../domain/play/skill-allocation";
import { getCoc7eFamilyData } from "../../../data-access/family-data";
import {
  calculateInterestSkillPoints,
  calculateOccupationSkillPoints,
  getParsedOccupationForEra,
} from "../../../data-access/helpers";
import { getAllowedSkillIds } from "../../occupation-skill-selection";
import { getChoiceLabel } from "../../occupation-skills/choice-label";
import { useCocPlay } from "../play-context";
import { CUSTOM_OCCUPATION, creditRating } from "./occupation-editor";
import { cardPools } from "./pools";

type Locale = "zh-TW" | "en";
const ATTRIBUTES = ["str", "con", "siz", "dex", "app", "int", "pow", "edu"] as const;
const SECTION = "space-y-2 rounded-xl border border-border/70 p-3";

function attributesOf(data: Record<string, unknown>): Record<string, { value: number }> {
  return Object.fromEntries(ATTRIBUTES.map((id) => {
    const raw = (data[id] as { value?: unknown } | undefined)?.value;
    return [id, { value: typeof raw === "number" && Number.isFinite(raw) ? raw : 0 }];
  }));
}

function safe(run: () => number): number | undefined {
  try {
    const value = run();
    return Number.isFinite(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Where the panel sticks beside the skill list: under the play view's sticky vitals bar, whose
 * height follows the layout, so it is measured rather than guessed.
 */
function useStickyTop(ref: RefObject<HTMLElement | null>): number {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const dock = ref.current?.closest("[data-coc-play-view]")?.querySelector<HTMLElement>("[data-coc-dock-top]");
    if (!dock) return;
    const measure = () => setTop((Number.parseFloat(getComputedStyle(dock).top) || 0) + dock.getBoundingClientRect().height + 12);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(dock);
    return () => observer?.disconnect();
  }, [ref]);
  return top;
}

const squash = (text: string) => text.replace(/[()（）[\]【】\s_]/g, "").toLowerCase();

/** A skill's name in both languages, from the System's catalogs (a card may be in either). */
function useSkillNames() {
  const { slug } = useCocPlay();
  return useMemo(() => {
    const read = (locale: Locale) => ((getCoc7eFamilyMessages(slug, locale) as { skill?: Record<string, unknown> }).skill ?? {});
    const zh = read("zh-TW");
    const en = read("en");
    const name = (dictionary: Record<string, unknown>, id: string) => (typeof dictionary[id] === "string" ? dictionary[id] as string : undefined);
    return { "zh-TW": (id: string) => name(zh, id), en: (id: string) => name(en, id) };
  }, [slug]);
}

/** The occupation's skill list with the System's ids. */
function templateSkills(skills: { fixed?: string[]; choices?: OccupationChoice[]; personal?: number }, slug: string): TemplateSkills {
  return {
    fixed: normalizeCoc7eSkillIds(skills.fixed ?? [], slug),
    choices: (skills.choices ?? []).map((choice) => (choice.options ? { ...choice, options: normalizeCoc7eSkillIds(choice.options, slug) } : choice)),
    personal: skills.personal ?? 0,
  };
}

/** The occupation list to compare from: the era's library, as the occupation dialog lists it. */
function OccupationPicker({ picked, onPick }: { picked: string; onPick: (value: string) => void }) {
  const t = useTranslations("cocPlay.editor.template");
  const { optionSources } = useSchemaStatic();
  const { resolveI18n } = useSchemaI18n();
  const [query, setQuery] = useState("");
  const list = useRef<HTMLUListElement | null>(null);
  useEffect(() => {
    list.current?.querySelector("[aria-selected='true']")?.scrollIntoView?.({ block: "nearest" });
  }, []);
  const options = useMemo(() => ((optionSources?.occupations ?? []) as SelectOption[]).filter((option) => option.value !== CUSTOM_OCCUPATION), [optionSources]);
  const shown = useMemo(() => {
    const words = query.normalize("NFKC").trim().toLowerCase();
    return words ? options.filter((option) => `${option.value} ${resolveI18n(String(option.label))}`.toLowerCase().includes(words)) : options;
  }, [options, query, resolveI18n]);
  return (
    <div className="space-y-2" data-coc-template-picker>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="h-11 w-full rounded-xl border border-border bg-muted/40 pl-9 pr-3"
        />
      </div>
      <ul ref={list} className="max-h-48 overflow-y-auto rounded-xl border border-border" role="listbox" aria-label={t("library")}>
        {shown.map((option) => {
          const selected = option.value === picked;
          return (
            <li key={String(option.value)} role="option" aria-selected={selected}>
              <button
                type="button"
                onClick={() => onPick(String(option.value))}
                className={cn("flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left hover:bg-muted", selected && "bg-accent/15 font-medium")}
              >
                <span className="truncate">{resolveI18n(String(option.label))}</span>
                {selected && <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted-foreground">{t("none")}</li>}
      </ul>
    </div>
  );
}

function Figure({ label, children, testId }: { label: string; children: ReactNode; testId: string }) {
  return (
    <div className="min-w-0" data-coc-template-figure={testId}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

function BudgetLine({ label, used, total, testId }: { label: string; used: number; total: number | undefined; testId: string }) {
  const t = useTranslations("cocPlay.editor.template");
  const over = total !== undefined && used > total;
  return (
    <div className="flex min-h-9 items-center justify-between gap-2" data-coc-template-budget={testId}>
      <span className="text-sm">{label}</span>
      <span className={cn("text-sm font-medium tabular-nums", over && "text-destructive")}>
        {total === undefined ? t("spentOnly", { used }) : t("spent", { used, total, left: total - used })}
      </span>
    </div>
  );
}

/**
 * 職業模板 (edit mode, beside the skill list): an occupation from the era's library, the sheet's
 * occupation by default, against the sheet. It shows the occupation's skill list (fixed skills,
 * choice slots, personal specialties) with what the sheet marks, its credit rating range, its skill
 * point formula with this investigator's total, the interest points (INT × 2), and the points the
 * sheet has spent from each pool. 套用 marks the fixed skills as occupation skills in one go and
 * leaves points and the card's occupation alone; choice slots stay the player's.
 */
export function OccupationTemplatePanel({ onClose, className }: { onClose: () => void; className?: string }) {
  const t = useTranslations("cocPlay.editor.template");
  const attr = useTranslations("attr");
  const tSkill = useTranslations("skill");
  const tModal = useTranslations("occupationSkillsModal");
  const locale: Locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const { data, slug, model, update, editable } = useCocPlay();
  const { optionSources } = useSchemaStatic();
  const { resolveI18n } = useSchemaI18n();
  const names = useSkillNames();
  const sectionRef = useRef<HTMLElement | null>(null);
  const stickyTop = useStickyTop(sectionRef);
  const era = typeof data.era === "string" ? data.era : "1920s";
  const stored = typeof data.occupation === "string" ? data.occupation : "";
  const library = stored !== "" && stored !== CUSTOM_OCCUPATION;
  const [picked, setPicked] = useState(library ? stored : "");
  const [choosing, setChoosing] = useState(!library);
  const parsed = picked ? getParsedOccupationForEra(picked, era, slug) : null;

  const family = getCoc7eFamilyData(slug);
  const rows = model.skillItems as AllocatedSkill[];
  const shown = useMemo(() => new Map(model.editSkills.map((row) => [row.id, row])), [model.editSkills]);
  const marked = (row: AllocatedSkill) => shown.get(row.id)?.occupation === true;
  const template = useMemo(() => (parsed ? templateSkills(parsed.skills, slug) : null), [parsed, slug]);
  const comparison = useMemo(() => {
    if (!template) return null;
    const specialization = new Map(rows.map((row) => [row.id, row.specializationName]));
    const sheetRows: TemplateRow[] = model.editSkills.map((row) => ({
      id: row.id, marked: row.occupation, specializationName: specialization.get(row.id), unnamedSlot: row.unnamedSlot,
    }));
    return compareOccupationTemplate(template, sheetRows, {
      allowedIds: (choice) => getAllowedSkillIds(choice, family),
      nameMatches: (row, fixedId) => {
        const own = row.specializationName ? squash(row.specializationName) : "";
        if (!own) return false;
        const suffix = fixedId.split(":")[1] ?? "";
        return [suffix, names["zh-TW"](fixedId), names.en(fixedId)].some((name) => !!name && squash(name) === own);
      },
    });
  }, [template, rows, model.editSkills, family, names]);

  const attributes = attributesOf(data);
  const occupationTotal = parsed ? safe(() => calculateOccupationSkillPoints(parsed.skillPointFormula, attributes)) : undefined;
  const interestTotal = attributes.int.value > 0 ? calculateInterestSkillPoints(attributes) : undefined;
  const pools = cardPools(data, slug, rows);
  const above = pointsAboveBase(rows, marked);
  const strays = unmarkedWithOccupationPoints(rows, marked);
  const credit = creditRating(rows);
  const pending = comparison ? pendingFixedSkills(comparison) : [];

  const skillName = (id: string) => {
    const own = tSkill.has(id) ? tSkill(id) : names[locale](id);
    const [parent, specialty] = id.split(":");
    if (!specialty) return own ?? id;
    const parentName = tSkill.has(parent) ? tSkill(parent) : parent;
    return t("specialty", { parent: parentName, name: own ?? specialty.replace(/_/g, " ") });
  };
  const rowName = (id: string) => {
    const row = shown.get(id);
    if (!row) return skillName(id);
    return row.unnamedSlot ? t("unnamedSlot", { name: row.names[locale] }) : row.names[locale];
  };
  const specialtyName = (id: string) => (tSkill.has(id) ? tSkill(id) : names[locale](id) ?? id.split(":")[1]?.replace(/_/g, " ") ?? id);
  const occupationLabel = (value: string) => {
    const option = ((optionSources?.occupations ?? []) as SelectOption[]).find((entry) => entry.value === value);
    return option ? resolveI18n(String(option.label)) : value;
  };
  const attributeName = (id: string) => attr(id.toUpperCase() as "STR");
  const formulaTerms = parsed ? describeSkillPointFormula(parsed.skillPointFormula) : null;
  const formula = formulaTerms
    ? formulaTerms.map(({ attributes: ids, multiplier }) => {
        const who = ids.length > 1 ? t("formulaMax", { names: ids.map(attributeName).join(t("or")) }) : attributeName(ids[0]);
        return multiplier === 1 ? who : `${who} × ${multiplier}`;
      }).join(" + ")
    : parsed?.skillPointFormula.replace(/^=/, "");
  const hasCreditRange = parsed !== null && !(parsed.creditMin === 0 && parsed.creditMax === 0);
  const creditOut = hasCreditRange && credit !== undefined && (credit < parsed.creditMin || credit > parsed.creditMax);

  const toggle = (rowId: string, next: boolean) => update((previous) => {
    const result = setOccupationMarks(rows, previous.occupationalSkills, [rowId], next);
    return { ...previous, [paths.skills]: toPlainJson(result.skills), occupationalSkills: result.occupationalSkills };
  });
  const apply = () => {
    if (!comparison || pending.length === 0) return;
    update((previous) => {
      const result = applyOccupationTemplate(rows, previous.occupationalSkills, comparison, specialtyName);
      return { ...previous, [paths.skills]: toPlainJson(result.skills), occupationalSkills: result.occupationalSkills };
    });
  };

  const fixedLine = (entry: FixedSkillEntry) => {
    const name = entry.rowId ? rowName(entry.rowId) : skillName(entry.id);
    const isMarked = entry.status === "marked";
    return (
      <li key={entry.id} className="flex min-h-9 items-center gap-2" data-coc-template-fixed={entry.id} data-status={entry.status}>
        {isMarked ? (
          <Check className="size-4 shrink-0 text-accent" aria-label={t("status.marked")} />
        ) : entry.status === "missing" ? (
          <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-label={t("status.missing")} />
        ) : (
          <Circle className="size-4 shrink-0 text-muted-foreground" aria-label={t("status.unmarked")} />
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate", isMarked && "font-medium")}>{name}</span>
          {entry.status === "unnamedSlot" && <span className="block text-xs text-muted-foreground">{t("willName", { name: skillName(entry.id) })}</span>}
          {entry.status === "missing" && <span className="block text-xs text-amber-700 dark:text-amber-300">{t("missing")}</span>}
        </span>
        {editable && entry.rowId && entry.status !== "unnamedSlot" && (
          <button
            type="button"
            aria-pressed={isMarked}
            aria-label={isMarked ? t("unmark", { name }) : t("mark", { name })}
            title={isMarked ? t("unmark", { name }) : t("mark", { name })}
            onClick={() => toggle(entry.rowId as string, !isMarked)}
            className={cn("inline-flex size-9 touch:target-44 shrink-0 items-center justify-center rounded-md hover:bg-muted", isMarked ? "text-accent" : "text-muted-foreground")}
          >
            <Briefcase className={cn("size-4", isMarked && "fill-accent/25")} aria-hidden="true" />
          </button>
        )}
      </li>
    );
  };

  return (
    <section
      ref={sectionRef}
      style={{ "--coc-template-top": `${stickyTop}px` } as CSSProperties}
      className={cn(
        "space-y-3 rounded-2xl border border-border bg-card p-4",
        "@[40rem]/skills:sticky @[40rem]/skills:top-[var(--coc-template-top)] @[40rem]/skills:max-h-[calc(100dvh-var(--coc-template-top)-1rem)] @[40rem]/skills:overflow-y-auto",
        className,
      )}
      aria-label={t("title")}
      data-coc-occupation-template
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{t("title")}</h3>
          <p className="truncate text-lg" data-coc-template-occupation>{picked ? occupationLabel(picked) : t("unpicked")}</p>
          {picked && picked !== stored && <p className="text-xs text-muted-foreground">{library ? t("comparing", { name: occupationLabel(stored) }) : t("comparingOnly")}</p>}
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t("close")} onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      {!eraUsesOccupation(era) ? (
        <p className="text-sm text-muted-foreground">{t("eraWithout")}</p>
      ) : (
        <>
          {stored === CUSTOM_OCCUPATION && !picked && <p className="text-sm text-muted-foreground">{t("customOccupation")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" aria-expanded={choosing} onClick={() => setChoosing((open) => !open)}>
              {choosing ? t("hideList") : t("pick")}
            </Button>
            {library && picked !== stored && (
              <Button type="button" variant="ghost" className="min-h-11" onClick={() => { setPicked(stored); setChoosing(false); }}>
                {t("backToSheet")}
              </Button>
            )}
          </div>
          {choosing && <OccupationPicker picked={picked} onPick={(value) => { setPicked(value); setChoosing(false); }} />}

          {parsed && template && comparison && (
            <>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-muted/50 p-3" data-coc-template-summary>
                <div className="col-span-2">
                  <Figure label={t("occupationPoints")} testId="occupation">
                    <span className="text-sm">{formula}</span>
                    <span className="ml-1 text-lg font-semibold">= {occupationTotal ?? "—"}</span>
                  </Figure>
                </div>
                <Figure label={t("interestPoints")} testId="interest">
                  <span className="text-sm">{attributeName("int")} × 2</span>
                  <span className="ml-1 text-lg font-semibold">= {interestTotal ?? "—"}</span>
                </Figure>
                <Figure label={t("creditRange")} testId="credit">
                  <span className="text-lg font-semibold">{hasCreditRange ? t("range", { min: parsed.creditMin, max: parsed.creditMax }) : t("creditUnlisted")}</span>
                  {credit !== undefined && (
                    <span className={cn("block text-xs", creditOut ? "font-medium text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
                      {creditOut ? t("creditOut", { value: credit }) : t("creditNow", { value: credit })}
                    </span>
                  )}
                </Figure>
              </dl>

              <section className={SECTION} aria-label={t("budget")} data-coc-template-budgets>
                <h4 className="text-sm font-semibold">{t("budget")}</h4>
                <BudgetLine label={t("occupation")} used={pools.occupation.used} total={occupationTotal} testId="occupation" />
                <BudgetLine label={t("interest")} used={pools.interest.used} total={interestTotal} testId="interest" />
                <p className="text-xs text-muted-foreground" data-coc-template-above>{t("aboveBase", { occupation: above.occupation, other: above.other })}</p>
                {strays.length > 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300" data-coc-template-strays>
                    {t("strays", { names: strays.map(rowName).join(t("separator")) })}
                  </p>
                )}
              </section>

              <section className={SECTION} aria-label={t("skills")} data-coc-template-skills>
                <h4 className="text-sm font-semibold">{t("fixed")}</h4>
                {comparison.fixed.length > 0 ? <ul>{comparison.fixed.map(fixedLine)}</ul> : <p className="text-sm text-muted-foreground">{t("noFixed")}</p>}
                {comparison.choices.length > 0 && (
                  <>
                    <h4 className="pt-1 text-sm font-semibold">{t("choices")}</h4>
                    <ul className="space-y-1">
                      {comparison.choices.map(({ choice, rowIds }, index) => {
                        const full = rowIds.length >= choice.count;
                        return (
                          <li key={index} className="flex items-start gap-2" data-coc-template-choice={index}>
                            {full ? <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                            <span className="min-w-0 flex-1">
                              <span className="block">{t("choice", { label: getChoiceLabel(choice, (key) => tSkill(key), tModal, slug), count: choice.count })}</span>
                              <span className="block text-xs text-muted-foreground tabular-nums">
                                {rowIds.length > 0
                                  ? t("filledWith", { filled: rowIds.length, count: choice.count, names: rowIds.map(rowName).join(t("separator")) })
                                  : t("filled", { filled: 0, count: choice.count })}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {comparison.personal.required > 0 && (
                  <div className="flex items-start gap-2 pt-1" data-coc-template-personal>
                    {comparison.personal.rowIds.length >= comparison.personal.required
                      ? <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                      : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      <span className="block">{t("personal", { count: comparison.personal.required })}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {comparison.personal.rowIds.length > 0
                          ? t("filledWith", { filled: comparison.personal.rowIds.length, count: comparison.personal.required, names: comparison.personal.rowIds.map(rowName).join(t("separator")) })
                          : t("filled", { filled: 0, count: comparison.personal.required })}
                      </span>
                    </span>
                  </div>
                )}
                {comparison.others.length > 0 && (
                  <p className="pt-1 text-xs text-muted-foreground" data-coc-template-others>
                    {t("others", { names: comparison.others.map(rowName).join(t("separator")) })}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">{t("creditAlways")}</p>
              </section>

              {editable && (
                <div className="space-y-1">
                  <Button type="button" className="min-h-11 w-full" disabled={pending.length === 0} onClick={apply} data-coc-template-apply>
                    <Briefcase className="size-4" aria-hidden="true" />
                    {pending.length === 0 ? t("applied") : t("apply", { count: pending.length })}
                  </Button>
                  <p className="text-xs text-muted-foreground">{t("applyHint")}</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
