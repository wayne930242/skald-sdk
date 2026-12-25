"use client";

import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";
import { PanelSkeleton } from "@skald/sheet-sdk/components/skeletons/panel-skeleton";
import { FieldSelect, FieldSelectItem, FieldSelectTrigger } from "@skald/sheet-sdk/components/ui/field-select";
import { SelectValue, SelectContent, SelectGroup, SelectLabel } from "@skald/sheet-sdk/components/ui/select";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { PolicyRow, PolicySummaryRow } from "@skald/sheet-sdk/components/ui/policy-row";
import type { PolicyValue } from "@skald/sheet-sdk/components/ui/segmented-policy";
import type { TableSetupCharacterRecipe, TableSetupEditorProps } from "@skald/sheet-sdk/modules/systems";
import {
  applyFateRecipe,
  FATE_PRESET_AXES,
  fateAxisOptions,
  loadFatePresetCatalog,
  type FatePresetAxis,
  type FatePresetCatalog,
  type FatePresetSelection,
} from "../domain/presets";
import { applyFateRecipeToOptions, importFateCardOptions } from "../options/setup";
import { importFateCharacterRecipe } from "./character-recipe";
import {
  FATE_NEW_ITEM_POLICY,
  FATE_POINT_OVERRIDES,
  hasFateItems,
  type FatePointOverride,
  type FateTableSetupConfig,
} from "./config";

/** The select's value for an axis the table leaves to the player. */
const PLAYER_CHOICE = "__player__";

/**
 * Fate's part of the 建卡規則 drawer. When the template declares the recipe's option slots (ADR
 * 0031, W3), the axes are edited there and this offers the shortcuts over them; otherwise (a
 * template without them) it is the older recipe editor on `config.system["fate-condensed"]`.
 */
export function FateTableSetupEditor(props: TableSetupEditorProps<FateTableSetupConfig>) {
  // An older part the template's slots could not take stays in the draft (withLegacyOptions):
  // the GM keeps editing it in the older form rather than having it hidden.
  return props.templateOptions && !hasFateItems(props.config)
    ? <FateRecipeShortcuts options={props.templateOptions} disabled={props.disabled} listCharacterRecipes={props.listCharacterRecipes} />
    : <FateLegacyTableSetupEditor {...props} />;
}

/** The preset catalog, loaded once the editor mounts. */
function useFateCatalog(): FatePresetCatalog | null | "failed" {
  const [catalog, setCatalog] = useState<FatePresetCatalog | null | "failed">(null);
  useEffect(() => {
    let live = true;
    loadFatePresetCatalog().then(
      (loaded) => { if (live) setCatalog(loaded); },
      () => { if (live) setCatalog("failed"); },
    );
    return () => { live = false; };
  }, []);
  return catalog;
}

/**
 * The recipe shortcuts and 「從角色卡帶入配方」 over the template's option slots (ADR 0031): a
 * shortcut sets the axes it moves; a card's recipe sets every axis as the card plays it, custom
 * definitions included. Each item keeps its policy; a new one starts locked (D1).
 */
function FateRecipeShortcuts({ options, disabled, listCharacterRecipes }: {
  options: NonNullable<TableSetupEditorProps<FateTableSetupConfig>["templateOptions"]>;
  disabled?: boolean;
  listCharacterRecipes?: TableSetupEditorProps<FateTableSetupConfig>["listCharacterRecipes"];
}) {
  const t = useTranslations("fateTableSetup");
  const catalog = useFateCatalog();
  if (catalog === "failed") return <p className="text-sm text-destructive">{t("editor.failed")}</p>;
  if (!catalog) return <PanelSkeleton label={t("editor.loading")} />;
  return (
    <fieldset className="space-y-2" data-fate-table-setup-editor="">
      <legend className="text-sm font-medium">{t("editor.shortcuts")}</legend>
      <p className="text-xs text-muted-foreground">{t("editor.shortcutsHint")}</p>
      <div className="flex flex-wrap gap-2">
        {catalog.recipes.filter((recipe) => recipe.set).map((recipe) => (
          <Button key={recipe.id} type="button" variant="outline" disabled={disabled} onClick={() => {
            const next = applyFateRecipeToOptions(options.config, recipe.id, catalog);
            if (next) options.onChange(next);
          }}>
            {t(`recipes.${recipe.id}`)}
          </Button>
        ))}
      </div>
      {listCharacterRecipes && (
        <FateCardImport listCharacterRecipes={listCharacterRecipes} disabled={disabled}
          onPick={(recipe) => options.onChange(importFateCardOptions(options.config, recipe, catalog))} />
      )}
    </fieldset>
  );
}

/** 「從角色卡帶入配方」: lists the viewer's Fate cards on demand and hands over the one picked. */
function FateCardImport({ listCharacterRecipes, disabled, onPick }: {
  listCharacterRecipes: NonNullable<TableSetupEditorProps<FateTableSetupConfig>["listCharacterRecipes"]>;
  disabled?: boolean;
  onPick: (recipe: unknown) => void;
}) {
  const t = useTranslations("fateTableSetup");
  const [cards, setCards] = useState<readonly TableSetupCharacterRecipe[] | "loading" | "failed" | null>(null);
  const pickerId = useId();
  const loadCards = async () => {
    setCards("loading");
    try {
      setCards(await listCharacterRecipes(["fateV2", "preset"]));
    } catch {
      setCards("failed");
    }
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" disabled={disabled || cards === "loading"} onClick={() => void loadCards()}>
        {t("editor.importRecipe")}
      </Button>
      {cards === "loading" && <InlinePending showLabel className="text-sm text-muted-foreground" label={t("editor.importLoading")} />}
      {cards === "failed" && <p className="text-sm text-destructive" role="alert">{t("editor.importFailed")}</p>}
      {cards && typeof cards !== "string" && (cards.length === 0 ? (
        <p className="text-sm text-muted-foreground" role="status">{t("editor.importEmpty")}</p>
      ) : (
        <div className="space-y-1 sm:max-w-sm">
          <label htmlFor={pickerId} className="text-sm">{t("editor.importChoose")}</label>
          <FieldSelect
            value=""
            disabled={disabled}
            onValueChange={(selectedValue) => {
              const card = cards.find(({ id }) => id === selectedValue);
              if (card) onPick(card.recipe);
            }}
          >
            <FieldSelectTrigger id={pickerId} className="w-full min-w-0">
              <SelectValue />
            </FieldSelectTrigger>
            <SelectContent>
              <FieldSelectItem value="" disabled>
                {t("editor.importPlaceholder")}
              </FieldSelectItem>
              {(["vault", "table"] as const).map((location) => {
                const group = cards.filter((card) => card.location === location);
                return (
                  group.length > 0 && (
                    <SelectGroup key={location}>
                      <SelectLabel>{t(`editor.importLocation.${location}`)}</SelectLabel>
                      {group.map((card) => (
                        <FieldSelectItem value={card.id} key={card.id}>
                          {card.name}
                        </FieldSelectItem>
                      ))}
                    </SelectGroup>
                  )
                );
              })}
            </SelectContent>
          </FieldSelect>
        </div>
      ))}
    </div>
  );
}

/**
 * The GM's Fate recipe for a table on a template without the recipe's option slots (ADR 0016 S2):
 * the recipe dialog's shortcuts and axis choices, each set item with its policy (locked or a
 * default players may change), and the point-buy numbers. What it stores is the result, never
 * the shortcut pressed.
 */
function FateLegacyTableSetupEditor({ config, baseline, onChange, disabled, listCharacterRecipes }: TableSetupEditorProps<FateTableSetupConfig>) {
  const t = useTranslations("fateTableSetup");
  const catalog = useFateCatalog();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const openRow = (key: string) => ({
    open: open.has(key),
    onOpenChange: (next: boolean) => setOpen((current) => {
      const copy = new Set(current);
      if (next) copy.add(key);
      else copy.delete(key);
      return copy;
    }),
  });
  if (catalog === "failed") return <p className="text-sm text-destructive">{t("editor.failed")}</p>;
  if (!catalog) return <PanelSkeleton label={t("editor.loading")} />;

  const preset = catalog.presets.find((entry) => entry.id === config.presetId)
    ?? catalog.presets.find((entry) => entry.id === catalog.defaultPreset)
    ?? catalog.presets[0];
  // What a new card would get: the preset's axes with the table's values over them.
  const effective: FatePresetSelection = { ...preset.axes };
  for (const axis of FATE_PRESET_AXES) {
    const value = config.selection[axis]?.value;
    if (value) effective[axis] = value;
  }
  const allocation = catalog.allocations.find((entry) => entry.id === effective.allocation);

  const setAxis = (axis: FatePresetAxis, value: string | null) => {
    const selection = { ...config.selection };
    if (value === null) delete selection[axis];
    else selection[axis] = { value, policy: config.selection[axis]?.policy ?? FATE_NEW_ITEM_POLICY };
    onChange({ ...config, presetId: preset.id, selection });
  };
  /** 自選 clears the item; 預設 or 鎖定 on a free item starts from the value a new card would get. */
  const setAxisPolicy = (axis: FatePresetAxis, policy: PolicyValue) => {
    const item = config.selection[axis];
    if (policy === "free") return setAxis(axis, null);
    if (!item) {
      onChange({ ...config, presetId: preset.id, selection: { ...config.selection, [axis]: { value: effective[axis], policy } } });
      return;
    }
    onChange({ ...config, selection: { ...config.selection, [axis]: { ...item, policy } } });
  };
  const setOverride = (key: FatePointOverride, value: number | null) => {
    const overrides = { ...config.overrides };
    if (value === null) delete overrides[key];
    else overrides[key] = { value, policy: config.overrides[key]?.policy ?? FATE_NEW_ITEM_POLICY };
    onChange({ ...config, overrides });
  };
  const setOverridePolicy = (key: FatePointOverride, policy: PolicyValue, book: number) => {
    const item = config.overrides[key];
    if (policy === "free") return setOverride(key, null);
    onChange({ ...config, overrides: { ...config.overrides, [key]: { value: item?.value ?? book, policy } } });
  };
  const applyRecipe = (recipeId: string) => {
    const result = applyFateRecipe(effective, recipeId, catalog);
    if (!result.ok) return;
    const selection = { ...config.selection };
    for (const axis of FATE_PRESET_AXES) {
      if (result.selection[axis] !== effective[axis]) {
        selection[axis] = { value: result.selection[axis], policy: config.selection[axis]?.policy ?? FATE_NEW_ITEM_POLICY };
      }
    }
    onChange({ ...config, presetId: preset.id, selection });
  };

  return (
    <div className="space-y-4" data-fate-table-setup-editor="">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("editor.shortcuts")}</legend>
        <p className="text-xs text-muted-foreground">{t("editor.shortcutsHint")}</p>
        <div className="flex flex-wrap gap-2">
          {catalog.recipes.filter((recipe) => recipe.set).map((recipe) => (
            <Button key={recipe.id} type="button" variant="outline" disabled={disabled} onClick={() => applyRecipe(recipe.id)}>
              {t(`recipes.${recipe.id}`)}
            </Button>
          ))}
        </div>
        {listCharacterRecipes && (
          <FateCardImport listCharacterRecipes={listCharacterRecipes} disabled={disabled}
            onPick={(recipe) => onChange(importFateCharacterRecipe(config, recipe, catalog))} />
        )}
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">{t("editor.choices")}</legend>
        {FATE_PRESET_AXES.map((axis) => {
          const item = config.selection[axis];
          const known = !item || fateAxisOptions(catalog, axis).some((option) => option.id === item.value);
          return (
            <ItemRow
              key={axis}
              id={`fate-setup-${axis}`}
              label={t(`items.${axis}`)}
              policy={item?.policy ?? "free"}
              value={!item ? t("editor.playerChoice") : known ? t(`options.${axis}.${item.value}`) : item.value}
              dirty={baseline !== undefined && !sameItem(item, baseline.selection[axis])}
              {...openRow(axis)}
              disabled={disabled}
              onPolicy={(policy) => setAxisPolicy(axis, policy)}
              warning={known ? undefined : t("editor.unknownOption")}
            >
              <FieldSelect
                value={item?.value ?? PLAYER_CHOICE}
                disabled={disabled}
                onValueChange={(selectedValue) => setAxis(axis, selectedValue === PLAYER_CHOICE ? null : selectedValue)}
              >
                <FieldSelectTrigger id={`fate-setup-${axis}`} className="w-full min-w-0">
                  <SelectValue />
                </FieldSelectTrigger>
                <SelectContent>
                  <FieldSelectItem value={PLAYER_CHOICE}>{t("editor.playerChoice")}</FieldSelectItem>
                  {!known && item && <FieldSelectItem value={item.value}>{item.value}</FieldSelectItem>}
                  {fateAxisOptions(catalog, axis).map((option) => (
                    <FieldSelectItem key={option.id} value={option.id}>
                      {t(`options.${axis}.${option.id}`)}
                    </FieldSelectItem>
                  ))}
                </SelectContent>
              </FieldSelect>
            </ItemRow>
          );
        })}
      </fieldset>
      {allocation?.kind === "pointBuy" && (
        <fieldset>
          <legend className="text-sm font-medium">{t("editor.points")}</legend>
          <p className="text-xs text-muted-foreground">{t("editor.pointsHint")}</p>
          {FATE_POINT_OVERRIDES.map((key) => {
            const item = config.overrides[key];
            const book = key === "pointBudget" ? allocation.budget : allocation.cap;
            return (
              <ItemRow
                key={key}
                id={`fate-setup-${key}`}
                label={t(`items.${key}`)}
                policy={item?.policy ?? "free"}
                value={item ? String(item.value) : t("editor.playerChoice")}
                dirty={baseline !== undefined && !sameItem(item, baseline.overrides[key])}
                {...openRow(key)}
                disabled={disabled}
                onPolicy={(policy) => setOverridePolicy(key, policy, book)}
              >
                <Input
                  className="max-sm:min-h-11"
                  id={`fate-setup-${key}`}
                  type="number"
                  min={1}
                  inputMode="numeric"
                  placeholder={String(book)}
                  value={item?.value ?? ""}
                  disabled={disabled}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setOverride(key, event.target.value === "" || !Number.isSafeInteger(value) || value < 1 ? null : value);
                  }}
                />
              </ItemRow>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}

/** Two stored items say the same: value and policy. */
function sameItem<V>(a: { value: V; policy: string } | undefined, b: { value: V; policy: string } | undefined): boolean {
  return a?.value === b?.value && a?.policy === b?.policy;
}

/** One item: a compact row (SPEC 29) with its value and policy tag, opening its control and policy (D1). */
function ItemRow({ id, label, policy, value, dirty, open, onOpenChange, disabled, onPolicy, warning, children }: {
  id: string;
  label: string;
  policy: PolicyValue;
  value: string;
  dirty: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  onPolicy: (policy: PolicyValue) => void;
  warning?: string;
  children: React.ReactNode;
}) {
  return (
    <PolicySummaryRow label={label} policy={policy} value={value} dirty={dirty} open={open} onOpenChange={onOpenChange} warning={warning}>
      <PolicyRow label={label} labelHidden controlId={id} policy={policy} onPolicyChange={onPolicy} disabled={disabled} warning={warning}>
        {children}
      </PolicyRow>
    </PolicySummaryRow>
  );
}
