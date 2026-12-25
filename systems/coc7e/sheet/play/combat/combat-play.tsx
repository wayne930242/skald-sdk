"use client";

import { use, useMemo } from "react";
import { Plus } from "lucide-react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations, type AbstractIntlMessages } from "next-intl";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { getCoc7eFamilyData } from "../../../data-access/family-data";
import { useOpenCocEditor } from "../editor-host";
import { useCocPlay } from "../play-context";
import { CombatStatChips } from "../vitals-bar";
import { reload, setRounds, spendRound } from "./ammo";
import { DefenseCard } from "./defense";
import { useCombatLabels } from "./labels";
import { loadCocCombatMessages } from "./messages";
import { useCombatRolls } from "./rolls";
import { WeaponCard, type WeaponActions } from "./weapon-card";

type Data = Record<string, unknown>;

/** A string or number damage bonus (`+1D4`, `0`), as the formula values hold it. */
function damageBonusOf(values: Data): string | number | undefined {
  const value = values.damageBonus;
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}

function CombatCards({ compact }: { compact: boolean }) {
  const t = useTranslations("cocCombat");
  const { slug, model, values, editable, update } = useCocPlay();
  const open = useOpenCocEditor();
  const { skillName, schema } = useCombatLabels();
  const rollContext = useRollOptional();
  const rolls = useCombatRolls({ rollContext, t: schema, translateSkill: skillName, damageBonus: damageBonusOf(values) });
  const catalog = useMemo(() => new Map(getCoc7eFamilyData(slug).weapons.map((option) => [option.id, option.ammo])), [slug]);

  const actions = useMemo<WeaponActions>(() => {
    const ammoOf = (id: string) => {
      const catalogId = model.weapons.find((weapon) => weapon.id === id)?.catalogId;
      return catalogId ? catalog.get(catalogId) : undefined;
    };
    // Read at write time: a round spent after the dice animation lands on the newest rows.
    const write = (change: (rows: readonly unknown[]) => unknown[]) =>
      update((previous) => {
        const rows = Array.isArray(previous.weapons) ? previous.weapons : [];
        const next = change(rows);
        return next === rows ? previous : { ...previous, weapons: toPlainJson(next) };
      });
    const base: WeaponActions = {
      attack: rolls.attack,
      damage: rolls.damage,
    };
    if (!editable) return base;
    return {
      ...base,
      spend: (id) => write((rows) => spendRound(rows, id, ammoOf(id))),
      reload: (id) => write((rows) => reload(rows, id, ammoOf(id))),
      setRounds: (id, current) => write((rows) => setRounds(rows, id, current, ammoOf(id))),
    };
  }, [rolls, editable, update, model.weapons, catalog]);

  const damageBonus = damageBonusOf(values);
  return (
    <div className="@container space-y-3" aria-label={t("label")}>
      {model.weapons.length > 0 ? (
        <ul className="grid gap-3 @[40rem]:grid-cols-2">
          {model.weapons.map((weapon) => (
            <WeaponCard
              key={weapon.id}
              weapon={weapon}
              canRoll={!!rollContext}
              catalogAmmo={weapon.catalogId ? catalog.get(weapon.catalogId) : undefined}
              damageBonus={damageBonus}
              actions={actions}
            />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t("none")}</p>
      )}
      <DefenseCard />
      {compact && <CombatStatChips />}
      {editable && (
        <button
          type="button"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border font-medium hover:bg-muted"
          onClick={() => open({ kind: "addWeapon" }, { fromPlay: true })}
          data-coc-weapon-add
        >
          <Plus className="size-4" aria-hidden="true" />
          {t(catalog.size > 0 ? "add" : "addCustom")}
        </button>
      )}
    </div>
  );
}

/**
 * 戰鬥 in play: a card per weapon, the defense rolls, and on a phone the combat values.
 * Its labels (`cocCombat`) load with the tab, under the play view's catalog.
 */
export function CombatPlay({ compact }: { compact: boolean }) {
  const locale = useLocale();
  const messages = useMessages();
  const combat = use(loadCocCombatMessages(locale));
  const merged = useMemo(() => ({ ...messages, ...combat }) as AbstractIntlMessages, [messages, combat]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      <CombatCards compact={compact} />
    </NextIntlClientProvider>
  );
}
