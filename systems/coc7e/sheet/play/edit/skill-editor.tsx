"use client";

import { useMemo, useState } from "react";
import { ClipboardList, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { SkillItemData as SchemaSkillItem, SkillsMaster } from "@skald/types/schema";
import { COC7E_CLASSIC_SLUG } from "@skald/types/system";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { NumberStepper } from "@skald/sheet-sdk/components/ui/number-stepper";
import { Switch } from "@skald/sheet-sdk/components/ui/switch";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import { AddSkillDialog } from "@skald/sheet-sdk/modules/character/ui/fields/add-skill-dialog";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { COC_PLAY_PATHS as paths } from "../../../domain/play/paths";
import {
  applySkillEdit,
  nextSkillPoints,
  readSkillSplit,
  type AllocatedSkill,
  type SkillPool,
  type SkillPools,
} from "../../../domain/play/skill-allocation";
import { parseSkillId } from "../../../domain/skill-utils";
import { recomputeDerivedSkillBases } from "../../../domain/derived-skill-bases";
import { DerivedSkillBasesSetting } from "./derived-skill-bases-setting";
import { activeSpecializations, availableMasterSkills } from "../../skill-list/available-skills";
import { useCocPlay } from "../play-context";
import { EditorRow, EditorShell } from "./editor-shell";
import { cardPools, hasPoolAllocations } from "./pools";

function useSkillRules() {
  const { data } = useCocPlay();
  const pulp = (data.pulpSettings ?? {}) as { pulpSkillLimit?: boolean };
  return { maxValue: pulp.pulpSkillLimit ? 495 : 99 };
}

function usePools(rows: readonly AllocatedSkill[]): SkillPools {
  const { data, slug } = useCocPlay();
  return useMemo(() => cardPools(data, slug, rows), [data, slug, rows]);
}

function PoolChip({ label, pool, testId }: { label: string; pool: SkillPool; testId: string }) {
  const t = useTranslations("cocPlay.editor.skill");
  const left = pool.total === undefined ? undefined : pool.total - pool.used;
  return (
    <span
      className={cn(
        "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm tabular-nums",
        left !== undefined && left < 0 ? "border-destructive/60 bg-destructive/10 text-destructive" : "border-border bg-muted/40",
      )}
      data-coc-pool={testId}
    >
      {left === undefined ? t("poolUsed", { name: label, used: pool.used }) : t("poolLeft", { name: label, left, total: pool.total ?? 0 })}
    </span>
  );
}

/** The two pools with what is left (an overspent pool turns red). */
export function SkillPoolsBar({ pools, className }: { pools: SkillPools; className?: string }) {
  const t = useTranslations("cocPlay.editor.skill");
  return (
    <div className={cn("flex flex-wrap gap-2", className)} role="group" aria-label={t("pools")} data-coc-pools>
      <PoolChip label={t("occupation")} pool={pools.occupation} testId="occupation" />
      <PoolChip label={t("interest")} pool={pools.interest} testId="interest" />
    </div>
  );
}

/** A skill row's writes: the resolved rows (as the improvement tick writes them) and the pools' bookkeeping. */
function useWriteSkills() {
  const { update, slug, model, system } = useCocPlay();
  const allocated = hasPoolAllocations(model.skillItems);
  return (rows: AllocatedSkill[]) => {
    update((previous) => recomputeDerivedSkillBases({
      ...previous,
      [paths.skills]: toPlainJson(rows),
      ...(allocated && (slug === COC7E_CLASSIC_SLUG || previous.skillPoints !== undefined)
        ? { skillPoints: nextSkillPoints(previous.skillPoints, cardPools(previous, slug, rows, true)) }
        : {}),
    }, system));
  };
}

/** Edit mode's top of 技能: the pools, 職業模板 (the occupation reference beside the list) and 新增技能 (library or custom). */
export function SkillsEditHeader({ templateOpen = false, onToggleTemplate }: { templateOpen?: boolean; onToggleTemplate?: () => void }) {
  const t = useTranslations("cocPlay.editor.skill");
  const { model, data, system } = useCocPlay();
  const write = useWriteSkills();
  const rows = model.skillItems as AllocatedSkill[];
  const pools = usePools(rows);
  const master = system.gameData.skills as SkillsMaster | undefined;
  const era = typeof data.era === "string" ? data.era : "1920s";
  const masterEraId = system.mappings.eraMappings?.[era] || era;
  const settings = (data.pulpSettings ?? {}) as { pulpSkills?: boolean };
  const dreamlands = (data.ruleVariants as { dreamlands?: boolean } | undefined)?.dreamlands ?? false;
  const available = useMemo(
    () => availableMasterSkills({ skillsMaster: master, currentIds: new Set(rows.map((row) => row.id)), masterEraId, pulpSkills: settings.pulpSkills ?? false, dreamlands }),
    [master, rows, masterEraId, settings.pulpSkills, dreamlands],
  );
  const specializations = useMemo(() => activeSpecializations(master), [master]);
  const add = (skill: SchemaSkillItem) => {
    const row: AllocatedSkill = {
      id: skill.id, name: skill.name, baseValue: skill.baseValue, value: skill.value, category: skill.category,
      improved: skill.improved ?? false, isSpecialization: skill.isSpecialization,
      specializationName: skill.specializationName, canImprove: skill.canImprove, isUserAdded: skill.isUserAdded ?? true,
    };
    write([...rows, row]);
  };
  return (
    <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3" data-coc-skills-edit-header>
      <DerivedSkillBasesSetting />
      <SkillPoolsBar pools={pools} />
      <div className="flex flex-wrap gap-2">
        {onToggleTemplate && (
          <Button
            type="button"
            variant={templateOpen ? "secondary" : "outline"}
            className="min-h-11"
            aria-pressed={templateOpen}
            onClick={onToggleTemplate}
            data-coc-occupation-template-toggle
          >
            <ClipboardList className="size-4" aria-hidden="true" />
            {t("template")}
          </Button>
        )}
        <AddSkillDialog
          availableSkills={available}
          specializations={specializations}
          era={era}
          currentSkills={rows as SchemaSkillItem[]}
          onAddSkill={add}
          trigger={(
            <Button type="button" variant="outline" className="min-h-11">
              <Plus className="size-4" aria-hidden="true" />
              {t("add")}
            </Button>
          )}
        />
      </div>
    </section>
  );
}

function Stepper({ id, label, hint, value, onChange, min }: { id: string; label: string; hint?: string; value: number; onChange: (value: number) => void; min?: number }) {
  const t = useTranslations("cocPlay.editor");
  return (
    <EditorRow label={label} hint={hint} htmlFor={id}>
      <NumberStepper
        id={id}
        value={value}
        onValueChange={onChange}
        min={min}
        decrementLabel={t("decrease", { name: label })}
        incrementLabel={t("increase", { name: label })}
        aria-label={label}
      />
    </EditorRow>
  );
}

/**
 * The skill editor (skills are edited only in this dialog): base, the occupation and interest points with
 * what each pool has left, growth, the specialty's or custom skill's name, and the occupation
 * flag. 儲存 writes the row's total and the pools' bookkeeping (`skillPoints`).
 */
export function SkillEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations("cocPlay.editor.skill");
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const { model, data, slug } = useCocPlay();
  const { maxValue } = useSkillRules();
  const write = useWriteSkills();
  const rows = model.skillItems as AllocatedSkill[];
  const row = rows.find((entry) => entry.id === id);
  const shown = model.editSkills.find((entry) => entry.id === id);
  const split = row ? readSkillSplit(row) : null;
  const parsed = parseSkillId(id);
  const custom = id.startsWith("custom_");
  const named = parsed.isBlankSlot || row?.isSpecialization === true;
  const [occupation, setOccupation] = useState(split?.occupation ?? 0);
  const [interest, setInterest] = useState(split?.interest ?? 0);
  const [growth, setGrowth] = useState(split?.growth ?? 0);
  const [base, setBase] = useState(split?.base ?? 1);
  const [name, setName] = useState(custom ? row?.name ?? "" : row?.specializationName ?? "");
  const [occupational, setOccupational] = useState(shown?.occupation ?? false);
  const edited = row ? applySkillEdit(row, { occupation, interest, growth, ...(custom ? { base, name } : named ? { name } : {}) }, { customName: custom }) : null;
  const draftRows = edited ? rows.map((entry) => (entry.id === id ? edited : entry)) : rows;
  const pools = cardPools(data, slug, draftRows, hasPoolAllocations(rows));
  if (!row || !split || !shown) return null;

  const total = (custom ? base : split.base) + occupation + interest + growth;
  const title = shown.unnamedSlot ? t("unnamed", { name: shown.names[locale] }) : shown.names[locale];
  const canRemove = custom || row.isUserAdded === true || named;
  const save = () => {
    const edited = draftRows.map((entry) => entry.id === id
      ? { ...entry, occupational: id === "credit_rating" ? true : occupational }
      : entry);
    write(edited);
    onClose();
  };
  const remove = () => {
    write(rows.filter((entry) => entry.id !== id));
    onClose();
  };

  return (
    <EditorShell
      name="skill"
      title={title}
      description={t("description", { base: custom ? base : split.base })}
      onClose={onClose}
      onSave={save}
      actions={canRemove && (
        <Button type="button" variant="ghost" className="min-h-11 text-destructive" onClick={remove}>
          <Trash2 className="size-4" aria-hidden="true" />
          {t("remove")}
        </Button>
      )}
    >
      {(named || custom) && (
        <EditorRow label={custom ? t("name") : t("specialty")} htmlFor="coc-skill-name">
          <ImeTextInput
            id="coc-skill-name"
            className="h-11 w-44 rounded-md border border-border bg-background px-2"
            value={name}
            onValueChange={setName}
            placeholder={custom ? t("namePlaceholder") : t("specialtyPlaceholder")}
            autoComplete="off"
          />
        </EditorRow>
      )}
      {custom && <Stepper id="coc-skill-base" label={t("base")} value={base} min={0} onChange={setBase} />}
      <SkillPoolsBar pools={pools} />
      <Stepper id="coc-skill-occupation" label={t("occupation")} value={occupation} min={0} onChange={setOccupation} />
      <Stepper id="coc-skill-interest" label={t("interest")} value={interest} min={0} onChange={setInterest} />
      <Stepper id="coc-skill-growth" label={t("growth")} hint={t("growthHint")} value={growth} onChange={setGrowth} />
      <EditorRow label={t("occupational")} hint={id === "credit_rating" ? t("creditAlwaysOccupational") : undefined} htmlFor="coc-skill-occupational">
        <Switch
          id="coc-skill-occupational"
          checked={id === "credit_rating" || occupational}
          disabled={id === "credit_rating"}
          onCheckedChange={setOccupational}
        />
      </EditorRow>
      <div className="flex items-baseline justify-between rounded-xl bg-muted/50 px-3 py-2" data-coc-skill-total>
        <span className="text-sm text-muted-foreground">{t("total")}</span>
        <span className={cn("text-2xl font-semibold tabular-nums", total > maxValue && "text-destructive")}>
          {total}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{Math.floor(total / 2)} | {Math.floor(total / 5)}</span>
        </span>
      </div>
      {total > maxValue && <p className="text-sm text-destructive" role="alert">{t("overMax", { max: maxValue })}</p>}
    </EditorShell>
  );
}
