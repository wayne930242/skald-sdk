"use client";

import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import type { RollFollowUpCharacter, RollFollowUpProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { weaponDamageBands, weaponDamageLabel, weaponExtremeParts } from "../domain/play/weapon-extreme";
import { damageBonusOf, readWeapon, rollExpression } from "./model";
import { ACTION_BUTTON_CLASS, useBusy, useFollowUpState } from "./shared";

/**
 * After a weapon hit at Extreme or Critical: maximum damage (and maximum DB), and for an impaling
 * weapon the base damage rolled again as a new roll (the plugin lists impaling weapons by catalog id).
 * A weapon with no catalog id (custom, or added before ids were kept) gets the impale toggle.
 */
export function ExtremeDamageFollowUp({
  character,
  system,
  roll,
  note,
  weaponId,
  state,
  updateState,
}: RollFollowUpProps & { character: RollFollowUpCharacter; weaponId: string }) {
  const t = useTranslations("cocFollowUp");
  // Kept in the desk's state for this result: a reopened card does not offer the impale roll again
  const store = { state, updateState };
  const { busy, run } = useBusy(store);
  const [band, setBand] = useFollowUpState(store, "band", 0);
  const [extra, setExtra] = useFollowUpState<number | null>(store, "extra", null);
  const weapon = readWeapon(system, character.data, weaponId);
  if (!weapon) return null;
  const bands = weaponDamageBands(weapon.damage);
  const parts = weaponExtremeParts(weapon, damageBonusOf(system, character.data), Math.min(band, bands.length - 1));
  if (!parts) return null;
  const name = weapon.name || weapon.skill;
  const canToggle = !weapon.catalogId && character.writable && extra === null;

  const setImpale = (impale: boolean) =>
    run(async () => {
      character.setField("weapons", (rows: unknown) =>
        Array.isArray(rows)
          ? rows.map((row) => (row && typeof row === "object" && (row as { id?: unknown }).id === weaponId ? { ...row, impale } : row))
          : rows);
      await character.save();
    });

  const rollImpale = () =>
    run(async () => {
      const rolled = await roll({
        expression: rollExpression(parts.base),
        label: t("extreme.impaleLabel", { weapon: name, base: parts.base }),
      });
      if (!rolled || rolled.followUpAlreadyPosted) return;
      setExtra(rolled.total);
      await note({ label: t("chat.extreme", { weapon: name }), value: Math.max(0, parts.fixed + rolled.total) });
    });

  return (
    <div className="space-y-3" data-coc-extreme-follow-up>
      <p className="text-sm font-semibold">{t("extreme.title", { weapon: name })}</p>
      {bands.length > 1 && (
        <div role="group" aria-label={t("extreme.band")} className="flex flex-wrap gap-1.5">
          {bands.map((text, index) => (
            <Button
              key={`${index}-${text}`}
              type="button"
              size="sm"
              variant={band === index ? "default" : "outline"}
              aria-pressed={band === index}
              disabled={extra !== null}
              onClick={() => setBand(index)}
              className="min-h-11 rounded-full tabular-nums md:min-h-8"
            >
              {text}
            </Button>
          ))}
        </div>
      )}
      <p className="text-sm tabular-nums">
        {t("extreme.fixed", { fixed: parts.fixed, damage: weaponDamageLabel(bands[Math.min(band, bands.length - 1)] ?? weapon.damage) })}
      </p>
      {canToggle && (
        <label className="flex items-center gap-3">
          <Checkbox
            checked={weapon.impale === true}
            disabled={busy}
            onCheckedChange={(checked) => void setImpale(checked === true)}
            className="size-5"
          />
          <span className="text-sm">{t("extreme.toggle")}</span>
        </label>
      )}
      {parts.impales ? (
        extra === null ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{t("extreme.impale", { base: parts.base })}</p>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void rollImpale()}
              className={ACTION_BUTTON_CLASS}
              data-coc-roll-impale
            >
              {t("extreme.rollImpale", { base: parts.base })}
            </Button>
          </div>
        ) : (
          <p className="text-sm font-semibold tabular-nums" data-coc-extreme-total>
            {t("extreme.total", { fixed: parts.fixed, extra, total: Math.max(0, parts.fixed + extra) })}
          </p>
        )
      ) : (
        <p className="text-sm font-semibold tabular-nums" data-coc-extreme-total>
          {t("extreme.noImpale", { fixed: parts.fixed })}
        </p>
      )}
    </div>
  );
}
