"use client";

import { FieldSelect, FieldSelectItem, FieldSelectTrigger } from "@skald/sheet-sdk/components/ui/field-select";
import { SelectValue, SelectContent } from "@skald/sheet-sdk/components/ui/select";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ListChecks, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SelectOption } from "@skald/types/schema";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Switch } from "@skald/sheet-sdk/components/ui/switch";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { eraUsesOccupation } from "../../../domain/constants";
import { getCoc7eFamilyData } from "../../../data-access/family-data";
import { getParsedOccupationForEra } from "../../../data-access/helpers";
import { playSkillValue } from "../../../domain/play/improvement";
import { useCocPlay } from "../play-context";
import { EditorRow, EditorShell } from "./editor-shell";
import { poolTotals } from "./pools";

type Data = Record<string, unknown>;

export const CUSTOM_OCCUPATION = "__custom__";
const ATTRIBUTES = ["str", "con", "siz", "dex", "app", "int", "pow", "edu"] as const;
const MULTIPLIERS = [1, 2, 3, 4, 5] as const;

interface CustomFormula {
  primaryAttribute: string;
  primaryMultiplier: number;
  useSecondaryAttribute: boolean;
  secondaryAttribute: string;
  secondaryMultiplier: number;
}

function readFormula(data: Data): CustomFormula {
  const raw = (data.customOccupationFormula ?? {}) as Record<string, unknown>;
  return {
    primaryAttribute: typeof raw.primaryAttribute === "string" ? raw.primaryAttribute : "edu",
    primaryMultiplier: Number(raw.primaryMultiplier) || 4,
    useSecondaryAttribute: raw.useSecondaryAttribute === true,
    secondaryAttribute: typeof raw.secondaryAttribute === "string" ? raw.secondaryAttribute : "int",
    secondaryMultiplier: Number(raw.secondaryMultiplier) || 2,
  };
}

/** The card's credit rating (the skill row's total). */
export function creditRating(rows: readonly { id: string; value?: number; baseValue: number | string }[]): number | undefined {
  const row = rows.find((entry) => entry.id === "credit_rating");
  return row ? playSkillValue(row) : undefined;
}

/**
 * The occupation dialog: an occupation from the era's library or a custom one (its name
 * and skill point formula), with the occupation's credit rating range and skill points. 儲存 runs
 * the family's occupation handlers, which set the pools' totals and the occupation's fixed skills;
 * 本職技能 then opens today's occupation skills dialog.
 */
export function OccupationEditor({ onClose }: { onClose: () => void }) {
  const t = useTranslations("cocPlay.editor.occupation");
  const attr = useTranslations("attr");
  const { data, slug, model, update } = useCocPlay();
  const { optionSources, handlers, setData } = useSchemaStatic();
  const { resolveI18n } = useSchemaI18n();
  const era = typeof data.era === "string" ? data.era : "1920s";
  const stored = typeof data.occupation === "string" ? data.occupation : "";
  // A System without an occupation library takes custom occupations only.
  const hasLibrary = getCoc7eFamilyData(slug).occupations.length > 0;
  const [source, setSource] = useState<"library" | "custom">(hasLibrary && stored && stored !== CUSTOM_OCCUPATION ? "library" : "custom");
  const [picked, setPicked] = useState(stored !== CUSTOM_OCCUPATION ? stored : "");
  const choice = source === "custom" ? CUSTOM_OCCUPATION : picked;
  const [customName, setCustomName] = useState(typeof data.customOccupationName === "string" ? data.customOccupationName : "");
  const [formula, setFormula] = useState(() => readFormula(data));
  const [query, setQuery] = useState("");
  const list = useRef<HTMLUListElement | null>(null);
  // The card's occupation shows in the list when the dialog opens.
  useEffect(() => {
    list.current?.querySelector("[aria-selected='true']")?.scrollIntoView?.({ block: "nearest" });
  }, [source]);
  const options = useMemo(() => ((optionSources?.occupations ?? []) as SelectOption[]).filter((option) => option.value !== CUSTOM_OCCUPATION), [optionSources]);
  const shown = useMemo(() => {
    const words = query.normalize("NFKC").trim().toLowerCase();
    return words ? options.filter((option) => `${option.value} ${resolveI18n(String(option.label))}`.toLowerCase().includes(words)) : options;
  }, [options, query, resolveI18n]);
  const parsed = choice && choice !== CUSTOM_OCCUPATION ? getParsedOccupationForEra(choice, era, slug) : null;
  const draft: Data = {
    ...data,
    occupation: choice,
    ...(choice === CUSTOM_OCCUPATION ? { customOccupationName: customName.trim(), customOccupationFormula: formula } : {}),
  };
  const points = poolTotals(draft, slug).occupation;
  const credit = creditRating(model.skillItems);
  const outOfRange = parsed && credit !== undefined && (credit < parsed.creditMin || credit > parsed.creditMax);

  if (!eraUsesOccupation(era)) {
    return (
      <EditorShell name="occupation" title={t("title")} onClose={onClose}>
        <p className="text-sm text-muted-foreground">{t("eraWithout")}</p>
      </EditorShell>
    );
  }

  const apply = (): Data => {
    const changes: Data = { occupation: choice };
    if (choice === CUSTOM_OCCUPATION) {
      changes.customOccupationName = customName.trim();
      changes.customOccupationFormula = formula;
    }
    update((previous) => ({ ...previous, ...changes }));
    const next = { ...data, ...changes };
    if (setData && (choice !== stored || choice === CUSTOM_OCCUPATION)) {
      if (choice !== stored) void handlers?.onOccupationChange?.(next, setData);
      if (choice === CUSTOM_OCCUPATION) void handlers?.onCustomOccupationFormulaChange?.(next, setData);
    }
    return next;
  };
  const openSkills = () => {
    const next = apply();
    onClose();
    if (setData) void handlers?.openOccupationSkillsModal?.(next, setData);
  };
  const setFormulaKey = <K extends keyof CustomFormula>(key: K, value: CustomFormula[K]) => setFormula((previous) => ({ ...previous, [key]: value }));
  const attrLabel = (id: string) => attr(id.toUpperCase() as "STR");

  return (
    <EditorShell
      reading={source === "library"}
      name="occupation"
      title={t("title")}
      onClose={onClose}
      onSave={() => {
        apply();
        onClose();
      }}
      saveDisabled={choice === ""}
      actions={handlers?.openOccupationSkillsModal && choice !== "" && (
        <Button type="button" variant="outline" className="min-h-11" onClick={openSkills}>
          <ListChecks className="size-4" aria-hidden="true" />
          {t("skills")}
        </Button>
      )}
    >
      {hasLibrary && <div className="flex gap-2" role="radiogroup" aria-label={t("source")}>
        {(["library", "custom"] as const).map((option) => {
          const active = option === source;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSource(option)}
              className={cn("min-h-11 flex-1 rounded-full border px-3", active ? "border-foreground bg-foreground font-medium text-background" : "border-border hover:bg-muted")}
            >
              {t(option)}
            </button>
          );
        })}
      </div>}
      <div className={cn("grid gap-3", source === "library" && "sm:grid-cols-2")}>
        {source === "custom" ? (
          <div className="space-y-1" data-coc-occupation-custom>
            <EditorRow label={t("customName")} htmlFor="coc-occupation-name">
              <ImeTextInput
                id="coc-occupation-name"
                className="h-11 w-44 rounded-md border border-border bg-background px-2"
                value={customName}
                onValueChange={setCustomName}
                placeholder={t("customNamePlaceholder")}
                autoComplete="off"
              />
            </EditorRow>
            <EditorRow label={t("primary")}>
              <span className="flex gap-1">
                <FieldSelect
                  value={formula.primaryAttribute}
                  onValueChange={(selectedValue) => setFormulaKey("primaryAttribute", selectedValue)}
                >
                  <FieldSelectTrigger
                    aria-label={t("primary")}
                    className="h-11 rounded-md border border-border bg-background px-2"
                  >
                    <SelectValue />
                  </FieldSelectTrigger>
                  <SelectContent>
                    {ATTRIBUTES.map((id) => (
                      <FieldSelectItem key={id} value={id}>
                        {attrLabel(id)}
                      </FieldSelectItem>
                    ))}
                  </SelectContent>
                </FieldSelect>
                <FieldSelect
                  value={formula.primaryMultiplier}
                  onValueChange={(selectedValue) => setFormulaKey("primaryMultiplier", Number(selectedValue))}
                >
                  <FieldSelectTrigger
                    aria-label={t("primaryMultiplier")}
                    className="h-11 rounded-md border border-border bg-background px-2"
                  >
                    <SelectValue />
                  </FieldSelectTrigger>
                  <SelectContent>
                    {MULTIPLIERS.map((value) => (
                      <FieldSelectItem key={value} value={value}>
                        × {value}
                      </FieldSelectItem>
                    ))}
                  </SelectContent>
                </FieldSelect>
              </span>
            </EditorRow>
            <EditorRow label={t("useSecondary")} htmlFor="coc-occupation-secondary">
              <Switch id="coc-occupation-secondary" checked={formula.useSecondaryAttribute} onCheckedChange={(checked) => setFormula((previous) => ({
                ...previous,
                useSecondaryAttribute: checked,
                // As the template's handler: two characteristics default to × 2 each.
                primaryMultiplier: checked && previous.primaryMultiplier === 4 ? 2 : previous.primaryMultiplier,
              }))} />
            </EditorRow>
            {formula.useSecondaryAttribute && (
              <EditorRow label={t("secondary")}>
                <span className="flex gap-1">
                  <FieldSelect
                    value={formula.secondaryAttribute}
                    onValueChange={(selectedValue) => setFormulaKey("secondaryAttribute", selectedValue)}
                  >
                    <FieldSelectTrigger
                      aria-label={t("secondary")}
                      className="h-11 rounded-md border border-border bg-background px-2"
                    >
                      <SelectValue />
                    </FieldSelectTrigger>
                    <SelectContent>
                      {ATTRIBUTES.map((id) => (
                        <FieldSelectItem key={id} value={id}>
                          {attrLabel(id)}
                        </FieldSelectItem>
                      ))}
                    </SelectContent>
                  </FieldSelect>
                  <FieldSelect
                    value={formula.secondaryMultiplier}
                    onValueChange={(selectedValue) => setFormulaKey("secondaryMultiplier", Number(selectedValue))}
                  >
                    <FieldSelectTrigger
                      aria-label={t("secondaryMultiplier")}
                      className="h-11 rounded-md border border-border bg-background px-2"
                    >
                      <SelectValue />
                    </FieldSelectTrigger>
                    <SelectContent>
                      {MULTIPLIERS.map((value) => (
                        <FieldSelectItem key={value} value={value}>
                          × {value}
                        </FieldSelectItem>
                      ))}
                    </SelectContent>
                  </FieldSelect>
                </span>
              </EditorRow>
            )}
          </div>
        ) : (
          <div className="space-y-2" data-coc-occupation-library>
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
            <ul ref={list} className="max-h-56 overflow-y-auto rounded-xl border border-border" role="listbox" aria-label={t("library")}>
              {shown.map((option) => {
                const selected = option.value === choice;
                return (
                  <li key={option.value} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => setPicked(String(option.value))}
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
        )}
        <div className="min-w-0 space-y-3 sm:max-h-[55dvh] sm:overflow-y-auto">
          <dl className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-sm" data-coc-occupation-summary>
            <div>
              <dt className="text-muted-foreground">{t("points")}</dt>
              <dd className="text-lg font-semibold tabular-nums">{points ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("creditRange")}</dt>
              <dd className="text-lg font-semibold tabular-nums" data-coc-credit-range>{parsed ? t("range", { min: parsed.creditMin, max: parsed.creditMax }) : "—"}</dd>
            </div>
          </dl>
          {credit !== undefined && parsed && (
            <p className={cn("-mt-1 text-sm", outOfRange ? "font-medium text-amber-700 dark:text-amber-300" : "text-muted-foreground")} data-coc-credit-now>
              {outOfRange ? t("creditOutOfRange", { value: credit }) : t("creditNowLong", { value: credit })}
            </p>
          )}
          {choice !== stored && stored && choice && <p className="text-xs text-muted-foreground">{t("changeHint")}</p>}
        </div>
      </div>
    </EditorShell>
  );
}
