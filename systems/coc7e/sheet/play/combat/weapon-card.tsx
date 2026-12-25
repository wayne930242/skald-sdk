"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { RollExpressionResult } from "@skald/dice/roll-expression";
import { AmmoCounter } from "@skald/sheet-sdk/modules/character/ui/play/weapons/ammo-counter";
import { WEAPON_TILE_CLASS, WeaponCardFrame } from "@skald/sheet-sdk/modules/character/ui/play/weapons/weapon-card-frame";
import type { RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import { useRollGesture, type CustomRollOptionsModule, type RollGestureOptions } from "@skald/sheet-sdk/modules/rolls/ui/dice/use-roll-gesture";
import { useSystemPluginUi } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-provider";
import { useDifficultySupported } from "@skald/sheet-sdk/modules/rolls/ui/hooks/use-difficulty-supported";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { PlayWeaponRow } from "../../../domain/play/play-model";
import { weaponDamageBands, weaponExtremeParts } from "../../../domain/play/weapon-extreme";
import { isMalfunction, malfunctionNumber, readAmmo } from "./ammo";
import { meaningful, useCombatLabels } from "./labels";
import { weaponBandLabels, weaponDamageRoll, type CombatWeapon } from "./rolls";

const LONG_PRESS = "touch-manipulation select-none [-webkit-touch-callout:none]";
export const TILE = WEAPON_TILE_CLASS;

export interface WeaponActions {
  /** Rolls the weapon's skill as the template's weapon roll did (`weapon:<row>`). */
  attack: (weapon: CombatWeapon, value: number, payload: RollControlPayload) => Promise<RollExpressionResult | null>;
  /** Rolls the damage (`damage:<row>`); a band picks one of a shotgun's range bands. */
  damage: (weapon: CombatWeapon, band?: string) => Promise<void>;
  /** Writes are off for a reader: these are absent. */
  spend?: (id: string) => void;
  reload?: (id: string) => void;
  setRounds?: (id: string, current: number) => void;
}

interface WeaponCardProps {
  weapon: PlayWeaponRow;
  /** A roll context is mounted; without one nothing rolls, as the template's weapon list. */
  canRoll: boolean;
  catalogAmmo?: string;
  damageBonus: string | number | undefined;
  actions: WeaponActions;
}

/** The CoC dice rule's long-press dialog, as sheet/roll-options/use-coc-roll-options.ts gives it. */
const COC_DICE_RULE = "coc7";

function useAttackOptions(targetValue: number | undefined, showDifficulty: boolean): Pick<RollGestureOptions, "controls" | "limits" | "customOptions"> {
  const load = useSystemPluginUi().rollOptions.get(COC_DICE_RULE)?.withBonusDice;
  if (!load) {
    return { controls: { cocBonusDice: true, cocDifficulty: showDifficulty }, limits: { minBonusDice: -2, maxBonusDice: 2 } };
  }
  return {
    // The registry types the module loosely: it cannot name the rolls context's dialog props.
    customOptions: {
      load: load as () => Promise<CustomRollOptionsModule>,
      data: { targetValue, showBonusDice: true, showDifficulty, minDice: -2, maxDice: 2 },
    },
  };
}

/**
 * One weapon: its skill, range, attacks and malfunction; the hit tile (a tap rolls the
 * skill, a long-press opens the roll's options), the damage tile with the Extreme damage, and for
 * a firearm its rounds: an attack spends one, at 0 the attack waits for a reload.
 */
export function WeaponCard({ weapon, canRoll, catalogAmmo, damageBonus, actions }: WeaponCardProps) {
  const locale = useLocale();
  const t = useTranslations("cocCombat");
  const { skillName, rangeName } = useCombatLabels();
  const difficultySupported = useDifficultySupported();
  const [malfunction, setMalfunction] = useState<{ rolled: number; value: number } | null>(null);
  const [undo, setUndo] = useState<number | null>(null);
  // A second tap while the dice roll would post a second attack off the same render's count
  const rolling = useRef(false);

  const name = weapon.name || skillName(weapon.skill) || t("unnamed");
  const value = weapon.hitValue;
  const ammo = readAmmo(weapon, catalogAmmo);
  const empty = ammo?.current === 0;
  const malfunctionAt = malfunctionNumber(weapon.malfunction);
  const range = meaningful(weapon.range);
  const attacks = meaningful(weapon.attacks);
  const meta = [
    skillName(weapon.skill),
    range && t("range", { range: rangeName(range) }),
    attacks && t("attacks", { attacks }),
    malfunctionAt !== undefined && t("malfunction", { value: malfunctionAt }),
  ].filter((part): part is string => !!part);

  // A 0 skill or no roll context rolls nothing (the template hides its roll then)
  const canAttack = canRoll && !!value && !empty;
  const attack = async (payload: RollControlPayload) => {
    if (!canAttack || value === undefined || rolling.current) return;
    rolling.current = true;
    setUndo(null);
    setMalfunction(null);
    let result: RollExpressionResult | null;
    try {
      result = await actions.attack(weapon, value, payload);
    } finally {
      rolling.current = false;
    }
    if (!result) return;
    if (ammo) actions.spend?.(weapon.id);
    if (isMalfunction(result.rolled, weapon.malfunction) && malfunctionAt !== undefined) {
      setMalfunction({ rolled: result.rolled, value: malfunctionAt });
    }
  };
  const options = useAttackOptions(value, difficultySupported);
  const gesture = useRollGesture({ rollName: name, targetValue: value, onRoll: attack, ...options });

  const parsed = canRoll ? weaponDamageRoll(weapon.damage, damageBonus) : null;
  const bands = weaponDamageBands(weapon.damage);
  const extreme = bands.length === 1 ? weaponExtremeParts(weapon, damageBonus, 0) : null;
  const damageText = weapon.damageLabel || "—";

  return (
    <WeaponCardFrame
      locale={locale}
      marker="coc"
      id={weapon.id}
      title={name}
      meta={meta}
      actions={<>
        <button
          type="button"
          className={cn(TILE, "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60", gesture.hasOptions && LONG_PRESS)}
          aria-label={value === undefined ? t("attackWithout", { weapon: name }) : t("attackWith", { weapon: name, value })}
          disabled={!canAttack}
          data-coc-weapon-attack
          {...(canAttack ? gesture.buttonProps : {})}
        >
          <span className="text-xl font-semibold tabular-nums">{value === undefined ? t("attackNone") : t("attack", { value })}</span>
          {value !== undefined && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {empty ? t("empty") : t("thresholds", { hard: Math.floor(value / 2), extreme: Math.floor(value / 5) })}
            </span>
          )}
        </button>
        <div className={cn(TILE, "p-0")}>
          {parsed?.kind === "single" ? (
            <button
              type="button"
              className="flex min-h-16 w-full flex-col items-start justify-center gap-0.5 rounded-xl px-4 py-2 text-left hover:bg-muted"
              aria-label={t("rollDamage", { weapon: name, damage: parsed.expression })}
              onClick={() => void actions.damage(weapon)}
              data-coc-weapon-damage
            >
              <DamageText damage={damageText} extreme={extreme} />
            </button>
          ) : (
            <div className="flex min-h-16 w-full flex-col items-start justify-center gap-1 px-4 py-2">
              <DamageText damage={damageText} extreme={extreme} />
              {parsed?.kind === "bands" && (
                <span className="flex flex-wrap gap-1">
                  {weaponBandLabels(parsed.expressions, weapon.range).map((band, index) => (
                    <button
                      key={band}
                      type="button"
                      className="min-h-9 rounded-full border border-border px-2.5 text-xs tabular-nums hover:bg-muted"
                      aria-label={t("rollBand", { weapon: name, band })}
                      onClick={() => void actions.damage(weapon, parsed.expressions[index])}
                    >
                      {band}
                    </button>
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
      </>}
      dialog={gesture.dialog}
      ammo={ammo && (
        <AmmoCounter marker="coc" name={name} ammo={ammo} controls={actions.spend && {
          spend: () => actions.spend?.(weapon.id),
          reload: () => {
            setMalfunction(null);
            actions.reload?.(weapon.id);
          },
          setRounds: (current) => actions.setRounds?.(weapon.id, current),
          undo, setUndo,
        }} />
      )}
      alert={malfunction && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/60 bg-destructive/10 p-3 text-sm" data-coc-malfunction>
          <span className="flex-1">{t("malfunctioned", malfunction)}</span>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-muted"
            aria-label={t("dismiss")}
            onClick={() => setMalfunction(null)}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    />
  );
}

function DamageText({ damage, extreme }: { damage: string; extreme: ReturnType<typeof weaponExtremeParts> }) {
  const t = useTranslations("cocCombat");
  return (
    <>
      <span className="text-xl font-semibold tabular-nums">{t("damage", { damage })}</span>
      {extreme && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {extreme.impales ? t("extremeImpale", { base: extreme.base, fixed: extreme.fixed }) : t("extremeMax", { fixed: extreme.fixed })}
        </span>
      )}
    </>
  );
}
