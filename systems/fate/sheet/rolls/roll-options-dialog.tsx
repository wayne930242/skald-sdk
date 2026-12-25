"use client";

import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { choiceCardVariants } from "@skald/sheet-sdk/components/ui/choice-card";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { FieldSelect, FieldSelectItem, FieldSelectTrigger } from "@skald/sheet-sdk/components/ui/field-select";
import { SelectValue, SelectContent } from "@skald/sheet-sdk/components/ui/select";
import { useId, useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { NumberStepper } from "@skald/sheet-sdk/components/ui/number-stepper";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { FateAction } from "../../domain/character";
import {
  FATE_ACTIONS,
  defaultFateRollOptions,
  fateScaleModes,
  gradeFateRoll,
  previewFateRoll,
  type FateAdvantageTarget,
  type FateOutcome,
  type FateRollOptions,
} from "../../domain/roll";
import { sheetRuleTargets } from "../../reference/rule-ids";
import { useFatePlay } from "../play/play-context";
import type { FatePlaySkill } from "../play/play-model";
import { MUTED } from "../play/card-styles";
import { signed } from "../play/skill-ladder";
import { OUTCOME_TONE, useLadderText } from "./roll-format";
import type { FateRollRules } from "./roll-rules";
import { fateGearHint, fateRollStunts } from "./roll-stunts";
import { useReturnFocus } from "./return-focus";

/** Phone: a bottom sheet over the page; wider: a centred dialog (frames 08 and 16). */
export const FATE_SHEET_DIALOG =
  "max-h-[92dvh] overflow-y-auto max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:p-4";

const ADVANTAGE_TARGETS = ["new", "known", "unknown"] as const satisfies readonly FateAdvantageTarget[];
const OPPOSITION_RANGE = { min: -10, max: 20 } as const;

const PREVIEW_TONE: Record<FateOutcome, string> = {
  fail: "bg-red-500/15 text-red-600 dark:text-red-300",
  tie: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  style: "bg-emerald-500/30 text-emerald-800 dark:text-emerald-200",
};

export interface FateRollOptionsDialogProps {
  skill: FatePlaySkill;
  label: string;
  rules: FateRollRules;
  onRoll: (options: FateRollOptions) => void;
  onClose: () => void;
}

/**
 * Roll options (frame 08), opened by a long press, right click or Shift+Enter. Starts from the
 * defaults (overcome against +0, nothing selected); cancelling or closing never rolls and never
 * uses a stunt. Gear and scale appear only when the character's preset enables them.
 */
export function FateRollOptionsDialog({ skill, label, rules, onRoll, onClose }: FateRollOptionsDialogProps) {
  const t = useTranslations("fateRolls.options");
  const ta = useTranslations("fateRolls.action");
  const { data, editable, openRules } = useFatePlay();
  const ladder = useLadderText();
  const ids = useId();
  const [options, setOptions] = useState<FateRollOptions>(defaultFateRollOptions);
  const set = (patch: Partial<FateRollOptions>) => setOptions((current) => ({ ...current, ...patch }));

  const stunts = useMemo(() => fateRollStunts(data, { id: skill.id, name: label }, options.action, editable), [data, skill.id, label, options.action, editable]);
  const availableStunts = new Set(stunts.filter((stunt) => stunt.available).map((stunt) => stunt.stuntId));
  const selectedStunts = options.stunts.filter((stunt) => availableStunts.has(stunt.stuntId));
  if (selectedStunts.length !== options.stunts.length) {
    setOptions({ ...options, stunts: selectedStunts });
  }
  const gear = fateGearHint(data);
  const scaleModes = rules.scale.enabled ? fateScaleModes(rules.scale, options.action) : [];
  const showGear = rules.ratings.enabled && options.action === "attack";

  const chooseAction = (action: FateAction) => {
    const allowed = new Set(fateRollStunts(data, { id: skill.id, name: label }, action, editable).filter((s) => s.available).map((s) => s.stuntId));
    setOptions((current) => ({
      ...current,
      action,
      stunts: current.stunts.filter((stunt) => allowed.has(stunt.stuntId)),
      // Gear counts only for an attack; a scale mode must suit the new action.
      ...(action === "attack" ? {} : { weapon: 0, armor: 0 }),
      scale: current.scale && rules.scale.enabled && fateScaleModes(rules.scale, action).some((mode) => mode.id === current.scale?.modeId) ? current.scale : null,
    }));
  };

  const toggleStunt = (stuntId: string, bonus: number, on: boolean) =>
    setOptions((current) => ({
      ...current,
      stunts: on ? [...current.stunts.filter((s) => s.stuntId !== stuntId), { stuntId, bonus }] : current.stunts.filter((s) => s.stuntId !== stuntId),
    }));

  const scaleMode = rules.scale.modes.find((mode) => mode.id === options.scale?.modeId);
  const scaleDifference = options.scale ? rules.scale.tiers.indexOf(options.scale.selfTier) - rules.scale.tiers.indexOf(options.scale.otherTier) : 0;
  const beforeRollBonus = scaleMode?.timing === "beforeRoll" && scaleDifference > 0 ? scaleMode.perTier * scaleDifference : 0;
  const preview = previewFateRoll(skill.rating, options, beforeRollBonus);
  const base = skill.rating + options.stunts.reduce((sum, s) => sum + s.bonus, 0) + beforeRollBonus;
  const scaleProblem = options.scale && (scaleDifference <= 0 ? "notHigher" : null);

  const parts = [
    `${label} ${signed(skill.rating)}`,
    ...options.stunts.map((chosen) => `${stunts.find((s) => s.stuntId === chosen.stuntId)?.title || t("stunt")} ${signed(chosen.bonus)}`),
    ...(beforeRollBonus ? [`${t("scale.title")} ${signed(beforeRollBonus)}`] : []),
  ];

  const returnFocus = useReturnFocus();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg" phone="full" className={FATE_SHEET_DIALOG} data-fate-roll-options onCloseAutoFocus={returnFocus}>
        <DialogHeader className="text-left">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="font-medium text-accent">{t("subtitle", { skill: label, rating: ladder(skill.rating) })}</DialogDescription>
        </DialogHeader>

        <fieldset className="min-w-0 space-y-2">
          <legend className="mb-1 inline-flex items-center gap-1 text-sm font-medium">
            {t("action")}
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t("rules", { section: t("action") })} onClick={() => openRules(sheetRuleTargets.actions)}>
              <BookOpen aria-hidden />
            </Button>
          </legend>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={2}
            className="grid w-full grid-cols-2 sm:grid-cols-4"
            aria-label={t("action")}
            value={options.action}
            onValueChange={(value) => {
              const action = FATE_ACTIONS.find((item) => item === value);
              if (action) chooseAction(action);
            }}
          >
            {FATE_ACTIONS.map((action) => (
              <ToggleGroupItem key={action} value={action} className="h-auto min-h-9 whitespace-normal">{ta(action)}</ToggleGroupItem>
            ))}
          </ToggleGroup>
          {options.action === "createAdvantage" && (
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              className="grid w-full grid-cols-3"
              aria-label={t("advantage.title")}
              value={options.advantage}
              onValueChange={(value) => {
                const advantage = ADVANTAGE_TARGETS.find((item) => item === value);
                if (advantage) set({ advantage });
              }}
            >
              {ADVANTAGE_TARGETS.map((target) => (
                <ToggleGroupItem key={target} value={target} className="h-auto min-h-9 whitespace-normal">{t(`advantage.${target}`)}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </fieldset>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <label htmlFor={`${ids}-opposition`} className="text-sm font-medium">{t("opposition")}</label>
            <div className="flex flex-wrap items-center gap-2">
              <NumberStepper
                id={`${ids}-opposition`}
                value={options.opposition}
                onValueChange={(value) => set({ opposition: Math.max(OPPOSITION_RANGE.min, Math.min(OPPOSITION_RANGE.max, Math.trunc(value))) })}
                min={OPPOSITION_RANGE.min}
                max={OPPOSITION_RANGE.max}
                decrementLabel={t("lower", { field: t("opposition") })}
                incrementLabel={t("raise", { field: t("opposition") })}
              />
              <span className="text-sm text-muted-foreground" data-fate-opposition-label>{ladder(options.opposition)}</span>
            </div>
            <p className={cn(MUTED, "text-xs")}>{t("oppositionHint")}</p>
          </div>

          {scaleModes.length > 0 && (
            <div className="min-w-0 space-y-1" data-fate-scale-options>
              <span className="text-sm font-medium">{t("scale.title")}</span>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={options.scale !== null}
                  onCheckedChange={(checked) => set({
                    scale: checked === true
                      ? { selfTier: gear.scaleTierId && rules.scale.tiers.includes(gear.scaleTierId) ? gear.scaleTierId : rules.scale.tiers[0] ?? "", otherTier: rules.scale.tiers[0] ?? "", modeId: scaleModes[0].id }
                      : null,
                  })}
                />
                {t("scale.apply")}
              </label>
              {options.scale && (
                <div className="grid gap-1.5">
                  {(["selfTier", "otherTier"] as const).map((side) => (
                    <label key={side} className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-2 text-sm">
                      <span>{t(`scale.${side}`)}</span>
                      <FieldSelect
                        value={options.scale?.[side] ?? ""}
                        onValueChange={(selectedValue) =>
                          setOptions((current) =>
                            current.scale ? { ...current, scale: { ...current.scale, [side]: selectedValue } } : current,
                          )
                        }
                      >
                        <FieldSelectTrigger className="w-full min-w-0">
                          <SelectValue />
                        </FieldSelectTrigger>
                        <SelectContent>
                          {rules.scale.tiers.map((tier) => (
                            <FieldSelectItem key={tier} value={tier}>
                              {t.has(`scale.tiers.${tier}`) ? t(`scale.tiers.${tier}`) : tier}
                            </FieldSelectItem>
                          ))}
                        </SelectContent>
                      </FieldSelect>
                    </label>
                  ))}
                  <label className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-2 text-sm">
                    <span>{t("scale.mode")}</span>
                    <FieldSelect
                      value={options.scale.modeId}
                      onValueChange={(selectedValue) =>
                        setOptions((current) =>
                          current.scale ? { ...current, scale: { ...current.scale, modeId: selectedValue } } : current,
                        )
                      }
                    >
                      <FieldSelectTrigger className="w-full min-w-0">
                        <SelectValue />
                      </FieldSelectTrigger>
                      <SelectContent>
                        {scaleModes.map((mode) => (
                          <FieldSelectItem key={mode.id} value={mode.id}>
                            {t(`scale.modes.${mode.timing}`, { value: mode.perTier })}
                          </FieldSelectItem>
                        ))}
                      </SelectContent>
                    </FieldSelect>
                  </label>
                  <p className={cn(MUTED, "text-xs")}>{scaleProblem ? t("scale.notHigher") : t("scale.difference", { tiers: scaleDifference })}</p>
                </div>
              )}
            </div>
          )}

          {showGear && (
            <div className="min-w-0 space-y-2 sm:col-span-2" data-fate-gear-options>
              {(["weapon", "armor"] as const).map((kind) => (
                <div key={kind} className="flex flex-wrap items-center gap-2">
                  <label htmlFor={`${ids}-${kind}`} className="w-28 text-sm font-medium">{t(`gear.${kind}`)}</label>
                  <NumberStepper
                    id={`${ids}-${kind}`}
                    value={options[kind]}
                    onValueChange={(value) => set({ [kind]: Math.max(0, Math.min(rules.ratings.enabled ? rules.ratings.max : 0, Math.trunc(value))) })}
                    min={0}
                    max={rules.ratings.enabled ? rules.ratings.max : 0}
                    decrementLabel={t("lower", { field: t(`gear.${kind}`) })}
                    incrementLabel={t("raise", { field: t(`gear.${kind}`) })}
                  />
                  {kind === "weapon" && gear.weapon !== undefined && <span className={cn(MUTED, "text-xs")}>{t("gear.yours", { rating: gear.weapon })}</span>}
                </div>
              ))}
            </div>
          )}
        </div>

        {stunts.length > 0 && (
          <fieldset className="min-w-0 space-y-2" data-fate-stunt-options>
            <legend className="text-sm font-medium">{t("stunts")}</legend>
            {stunts.map((stunt) => {
              const checked = options.stunts.some((s) => s.stuntId === stunt.stuntId);
              return (
                <label
                  key={stunt.stuntId}
                  className={cn(choiceCardVariants({ selected: checked }), !stunt.available && "opacity-60")}
                >
                  <Checkbox
                    className="mt-1"
                    checked={checked}
                    disabled={!stunt.available}
                    onCheckedChange={(value) => toggleStunt(stunt.stuntId, stunt.bonus, value === true)}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block font-medium text-accent">{stunt.title || t("stunt")} {signed(stunt.bonus)}</span>
                    <span className="block text-sm">{stunt.condition ? t("confirmCondition", { condition: stunt.condition }) : t("confirmFiction")}</span>
                    {stunt.blocked && <span className="block text-xs text-muted-foreground">{t(`stuntBlocked.${stunt.blocked}`)}</span>}
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}

        <section className="rounded-lg border border-border bg-muted/30 p-3" aria-label={t("preview.title")} data-fate-roll-preview>
          <p className="text-xs font-medium text-muted-foreground">{t("preview.title")}</p>
          <p className="font-display text-2xl text-accent">{ladder(base)}</p>
          <p className="text-sm [overflow-wrap:anywhere]">{parts.join(" + ")}</p>
          <ol className="mt-2 grid grid-cols-9 gap-0.5 text-center text-2xs tabular-nums" aria-label={t("preview.range", { opposition: signed(options.opposition) })}>
            {preview.map((cell) => (
              <li key={cell.dice} className={cn("rounded px-0.5 py-1", PREVIEW_TONE[cell.outcome])} title={t(`preview.cell`, { dice: signed(cell.dice), total: signed(cell.total) })}>
                <span className="block">{signed(cell.dice)}</span>
                <span className="sr-only">{t("preview.cell", { dice: signed(cell.dice), total: signed(cell.total) })} {t(`preview.outcome.${cell.outcome}`)}</span>
              </li>
            ))}
          </ol>
          <p className={cn(MUTED, "mt-1 text-xs")}>
            {t("preview.note")}{" "}
            <span className={OUTCOME_TONE[gradeFateRoll(base, options.opposition).outcome]}>{t(`preview.outcome.${gradeFateRoll(base, options.opposition).outcome}`)}</span>
          </p>
        </section>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="min-w-24" onClick={onClose}>{t("cancel")}</Button>
          <Button
            type="button"
            className="min-w-28"
            disabled={Boolean(scaleProblem)}
            onClick={() => onRoll(options)}
          >
            {t("roll")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
