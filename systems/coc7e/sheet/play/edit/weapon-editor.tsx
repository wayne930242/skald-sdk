"use client";

import { FieldSelect, FieldSelectItem, FieldSelectTrigger } from "@skald/sheet-sdk/components/ui/field-select";
import { SelectValue, SelectContent } from "@skald/sheet-sdk/components/ui/select";
import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { NumberStepper } from "@skald/sheet-sdk/components/ui/number-stepper";
import { Switch } from "@skald/sheet-sdk/components/ui/switch";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { translateSchemaKey } from "@skald/sheet-sdk/lib/i18n/schema-key-helpers";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { DerivedValue, useStagedOverrides } from "@skald/sheet-sdk/modules/character/ui/derived/derived-value";
import { getCoc7eFamilyData } from "../../../data-access/family-data";
import type { WeaponOption } from "../../../domain/types";
import type { PlayWeapon } from "../../../domain/play/play-model";
import { IMPALING_WEAPON_IDS } from "../../../domain/play/weapon-extreme";
import { isWeaponDamageSyntaxValid, normalizeWeaponDamageInput } from "../../weapons/weapon-damage";
import { useOpenCocEditor } from "../editor-host";
import { useCocPlay } from "../play-context";
import { CategoryChips } from "@skald/sheet-sdk/modules/character/ui/play/library/category-chips";
import { EditorRow, EditorShell } from "./editor-shell";

type WeaponRow = PlayWeapon & Record<string, unknown>;

function useWeapons() {
  const { data, schema, update } = useCocPlay();
  const rows = (Array.isArray(data.weapons) ? data.weapons : []) as WeaponRow[];
  const field = schema.fields.weapons as { maxItems?: number } | undefined;
  const maxItems = field?.maxItems ?? 5;
  const write = (next: WeaponRow[]) => update((previous) => ({ ...previous, weapons: toPlainJson(next) }));
  return { rows, maxItems, write };
}

function useWeaponLabels() {
  const { t } = useSchemaI18n();
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const { model } = useCocPlay();
  const skillName = (id: string) => {
    const row = model.skills.find((skill) => skill.id === id) ?? model.skills.find((skill) => skill.id === id.split(":")[0]);
    // A specialization the card has no row for (弓 on most cards) still has its name in the system's messages.
    return row?.names[locale] ?? translateSchemaKey(t, `skill.${id}`, id);
  };
  return {
    weaponName: (id: string) => translateSchemaKey(t, `weapon.${id}`, id),
    categoryName: (id: string) => translateSchemaKey(t, `weapon.category.${id}`, id),
    skillName,
  };
}

const ALL = "all";

/** A weapon row from the family's catalog, as today's weapon list adds it (with its catalog id). */
export function weaponFromOption(option: WeaponOption, name: string, id: string): WeaponRow {
  return {
    id,
    catalogId: option.id,
    name,
    skill: option.skill,
    damage: option.damageEffect ? `${option.damage}+${option.damageEffect}` : option.damage,
    range: option.rangeUnit ? `${option.range}${option.rangeUnit}` : option.range,
    attacks: option.attacks,
    ammo: option.ammo,
    malfunction: option.malfunction,
  };
}

/** 戰鬥 in edit mode: the weapons (a tap edits one), library and custom entries, and the combat values. */
export function CombatEditPanel() {
  const t = useTranslations("cocPlay.editor.weapons");
  const separator = useTranslations("cocPlay.separator");
  const open = useOpenCocEditor();
  const { model } = useCocPlay();
  const { rows, maxItems } = useWeapons();
  const canAdd = rows.length < maxItems;
  return (
    <div className="space-y-3" data-coc-combat-edit>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4" aria-label={t("title")}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">{t("title")}</h3>
          <span className="text-xs text-muted-foreground tabular-nums">{t("count", { count: rows.length, max: maxItems })}</span>
        </div>
        <ul className="divide-y divide-border/60">
          {model.weapons.map((weapon) => (
            <li key={weapon.id}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center gap-3 rounded-md px-1 text-left hover:bg-muted/50"
                aria-label={t("edit", { name: weapon.name || t("unnamed") })}
                onClick={() => open({ kind: "weapon", id: weapon.id })}
                data-coc-weapon-edit={weapon.id}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{weapon.name || t("unnamed")}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[weapon.damageLabel, weapon.range, weapon.attacks].filter(Boolean).join(separator("dot"))}</span>
                </span>
                {weapon.hitValue !== undefined && <span className="text-lg font-semibold tabular-nums">{weapon.hitValue}</span>}
                <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="py-3 text-sm text-muted-foreground">{t("empty")}</li>}
        </ul>
        <Button type="button" variant="outline" className="min-h-11 w-full" disabled={!canAdd} onClick={() => open({ kind: "addWeapon" })}>
          <Plus className="size-4" aria-hidden="true" />
          {canAdd ? t("add") : t("full", { max: maxItems })}
        </Button>
      </section>
      <CombatValues />
    </div>
  );
}

const COMBAT_VALUES = ["mov", "damageBonus", "build"] as const;

/** A combat value the template keeps as a plain field: entered here, written as it changes. */
function EnteredCombatValue({ id, label }: { id: (typeof COMBAT_VALUES)[number]; label: string }) {
  const editor = useTranslations("cocPlay.editor");
  const { data, schema, setField } = useCocPlay();
  const field = schema.fields[id];
  const value = data[id];
  return (
    <EditorRow label={label} htmlFor={`coc-combat-${id}`}>
      {field?.type === "number" ? (
        <NumberStepper
          id={`coc-combat-${id}`}
          value={typeof value === "number" ? value : 0}
          min={typeof field.min === "number" ? field.min : undefined}
          onValueChange={(next) => setField(id, next)}
          decrementLabel={editor("decrease", { name: label })}
          incrementLabel={editor("increase", { name: label })}
          aria-label={label}
        />
      ) : (
        <ImeTextInput
          id={`coc-combat-${id}`}
          className="h-11 w-28 rounded-md border border-border bg-background px-2 text-center tabular-nums"
          value={typeof value === "string" || typeof value === "number" ? String(value) : ""}
          onValueChange={(next) => setField(id, next)}
          autoComplete="off"
        />
      )}
    </EditorRow>
  );
}

/** MOV, damage bonus and build: derived with an override where the template computes them, else entered. */
function CombatValues() {
  const t = useTranslations("cocPlay.editor.weapons");
  const stats = useTranslations("cocPlay.editor.combat");
  const editor = useTranslations("cocPlay.editor");
  const overrides = useStagedOverrides();
  const { schema, values } = useCocPlay();
  const fallback = (id: string) => {
    const value = values[id];
    return typeof value === "number" || typeof value === "string" ? value : undefined;
  };
  return (
    <section className="space-y-1 rounded-2xl border border-border bg-card p-4" aria-label={t("values")} data-coc-combat-values>
      <h3 className="font-semibold">{t("values")}</h3>
      {COMBAT_VALUES.map((id) => schema.fields[id]?.type === "computed" ? (
        <DerivedValue
          key={id}
          stage={overrides.stage}
          staged={overrides.changes[id]}
          fieldId={id}
          label={stats(id)}
          fallback={fallback(id)}
          numeric={id !== "damageBonus"}
        />
      ) : <EnteredCombatValue key={id} id={id} label={stats(id)} />)}
      {Object.keys(overrides.changes).length > 0 && (
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={overrides.clear}>{editor("cancel")}</Button>
          <Button type="button" className="min-h-11" onClick={() => { overrides.save(); overrides.clear(); }}>{editor("save")}</Button>
        </div>
      )}
    </section>
  );
}

/** The weapon library (the family's catalog) and a custom entry. */
export function AddWeaponDialog({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const t = useTranslations("cocPlay.editor.weapons");
  const separator = useTranslations("cocPlay.separator");
  const { slug } = useCocPlay();
  const { rows, maxItems, write } = useWeapons();
  const { weaponName, categoryName, skillName } = useWeaponLabels();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(ALL);
  const catalog = useMemo(() => getCoc7eFamilyData(slug).weapons.filter((weapon) => weapon.skill !== "" || weapon.damage !== ""), [slug]);
  // the catalog's categories in catalog order
  const chips = useMemo(
    () => [{ id: ALL, label: t("all") }, ...[...new Set(catalog.map((option) => option.category).filter(Boolean))].map((id) => ({ id, label: categoryName(id) }))],
    [catalog, categoryName, t],
  );
  const shown = useMemo(() => {
    const words = query.normalize("NFKC").trim().toLowerCase();
    return catalog.filter((option) =>
      (category === ALL || option.category === category)
      && (!words || `${option.id} ${weaponName(option.id)} ${skillName(option.skill)}`.toLowerCase().includes(words)));
  }, [catalog, category, query, weaponName, skillName]);
  const add = (row: WeaponRow) => {
    if (rows.length >= maxItems) return;
    write([...rows, row]);
    onOpen(row.id);
  };
  const id = () => `weapon_${Date.now()}`;
  return (
    <EditorShell reading name="add-weapon" title={t("add")} onClose={onClose}>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => add({ id: id(), name: "", skill: "", damage: "", range: "", attacks: "1", ammo: "-", impale: false })}
      >
        <Plus className="size-4" aria-hidden="true" />
        {t("custom")}
      </Button>
      {catalog.length > 0 && <>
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
      <CategoryChips chips={chips} value={category} onChange={setCategory} label={t("categories")} />
      <ul className="max-h-72 overflow-y-auto rounded-xl border border-border" aria-label={t("library")}>
        {shown.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left hover:bg-muted"
              onClick={() => add(weaponFromOption(option, weaponName(option.id), id()))}
              data-coc-weapon-option={option.id}
            >
              <span className="min-w-0 truncate">{weaponName(option.id)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{skillName(option.skill)}{separator("dot")}{option.damage}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">{t("none")}</li>}
      </ul>
      </>}
    </EditorShell>
  );
}

const TEXT_FIELDS = ["damage", "range", "attacks", "ammo", "malfunction"] as const;

/** One weapon: name, skill, damage, range, attacks, ammo, malfunction; custom weapons set impale. */
export function WeaponEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations("cocPlay.editor.weapons");
  const { model } = useCocPlay();
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const { rows, write } = useWeapons();
  const row = rows.find((weapon) => weapon.id === id);
  const shown = model.weapons.find((weapon) => weapon.id === id);
  // A weapon just added from the library arrives with the next data: the draft starts from it then.
  const [edits, setEdits] = useState<Partial<WeaponRow>>({});
  if (!row) return null;
  const draft: WeaponRow = { ...row, ...edits };
  const custom = !shown?.catalogId;
  const damageValid = draft.damage.trim() === "" || isWeaponDamageSyntaxValid(normalizeWeaponDamageInput(draft.damage));
  const set = (key: string, value: unknown) => setEdits((previous) => ({ ...previous, [key]: value }));
  const save = () => {
    const next: WeaponRow = { ...draft, damage: normalizeWeaponDamageInput(draft.damage) };
    // A typed count is the new load: the recorded full load (combat/ammo.ts) goes with the old count
    if (edits.ammo !== undefined && edits.ammo !== row.ammo) delete next.ammoMax;
    write(rows.map((weapon) => (weapon.id === id ? next : weapon)));
    onClose();
  };
  const remove = () => {
    write(rows.filter((weapon) => weapon.id !== id));
    onClose();
  };
  const skills = model.skills;
  return (
    <EditorShell
      name="weapon"
      title={draft.name || t("unnamed")}
      onClose={onClose}
      onSave={save}
      saveDisabled={!damageValid}
      actions={(
        <Button type="button" variant="ghost" className="min-h-11 text-destructive" onClick={remove}>
          <Trash2 className="size-4" aria-hidden="true" />
          {t("remove")}
        </Button>
      )}
    >
      <EditorRow label={t("field.name")} htmlFor="coc-weapon-name">
        <ImeTextInput id="coc-weapon-name" className="h-11 w-48 rounded-md border border-border bg-background px-2" value={draft.name} onValueChange={(value) => set("name", value)} autoComplete="off" />
      </EditorRow>
      <EditorRow label={t("field.skill")} htmlFor="coc-weapon-skill">
        <FieldSelect value={draft.skill} onValueChange={(selectedValue) => set("skill", selectedValue)}>
          <FieldSelectTrigger
            id="coc-weapon-skill"
            className="h-11 w-48 rounded-md border border-border bg-background px-2"
          >
            <SelectValue />
          </FieldSelectTrigger>
          <SelectContent>
            <FieldSelectItem value="">{t("noSkill")}</FieldSelectItem>
            {draft.skill && !skills.some((skill) => skill.id === draft.skill) && (
              <FieldSelectItem value={draft.skill}>{draft.skill}</FieldSelectItem>
            )}
            {skills.map((skill) => (
              <FieldSelectItem key={skill.id} value={skill.id}>
                {skill.names[locale]} ({skill.value})
              </FieldSelectItem>
            ))}
          </SelectContent>
        </FieldSelect>
      </EditorRow>
      {TEXT_FIELDS.map((key) => (
        <EditorRow key={key} label={t(`field.${key}`)} htmlFor={`coc-weapon-${key}`}>
          <ImeTextInput
            integerArrows
            min={0}
            id={`coc-weapon-${key}`}
            className={cn("h-11 w-48 rounded-md border bg-background px-2", key === "damage" && !damageValid ? "border-destructive" : "border-border")}
            value={String(draft[key] ?? "")}
            onValueChange={(value) => set(key, value)}
            aria-invalid={key === "damage" && !damageValid}
            autoComplete="off"
          />
        </EditorRow>
      ))}
      {!damageValid && <p className="text-sm text-destructive" role="alert">{t("damageInvalid")}</p>}
      {custom ? (
        <EditorRow label={t("field.impale")} hint={t("impaleHint")} htmlFor="coc-weapon-impale">
          <Switch id="coc-weapon-impale" checked={draft.impale === true} onCheckedChange={(checked) => set("impale", checked)} />
        </EditorRow>
      ) : (
        <p className="text-xs text-muted-foreground">{IMPALING_WEAPON_IDS.has(shown?.catalogId ?? "") ? t("impales") : t("noImpale")}</p>
      )}
    </EditorShell>
  );
}
