"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useCocPlay } from "../play-context";

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** `t(key)` or `fallback` when the catalog has no such key (as lib/i18n/schema-key-helpers, kept out of the route chunk). */
function translateKey(t: Translate, key: string, fallback: string): string {
  const translated = t(key);
  return translated === key ? fallback : translated;
}

/** A weapon's or defense's skill as the sheet names it: `射擊：手槍`, `格鬥：鬥毆`, `閃避`. */
export function useCombatLabels() {
  const t = useTranslations("cocCombat");
  const { t: schema } = useSchemaI18n();
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const { model } = useCocPlay();
  const skillName = useCallback((id: string): string => {
    if (!id) return "";
    const row = model.skills.find((skill) => skill.id === id);
    const name = row?.names[locale] ?? translateKey(schema, `skill.${id}`, id.includes(":") ? id.slice(id.indexOf(":") + 1) : id);
    const colon = id.indexOf(":");
    if (colon <= 0) return name;
    const parent = translateKey(schema, `skill.${id.slice(0, colon)}`, "");
    return parent && !name.includes(parent) ? t("specialty", { parent, name }) : name;
  }, [model.skills, locale, schema, t]);
  /** `touch` → 接觸, `30yards` → `30 碼`; anything else as typed. */
  const rangeName = useCallback((range: string): string => {
    const value = range.trim();
    const whole = translateKey(schema, `range.${value}`, "");
    if (whole) return whole;
    const match = /^([\d./×x*+-]+)\s*([a-z_]+)$/.exec(value);
    const unit = match ? translateKey(schema, `range.${match[2]}`, "") : "";
    return match && unit ? `${match[1]} ${unit}` : value;
  }, [schema]);
  return { skillName, rangeName, schema };
}

/** Range and ammo columns write `-` for none. */
export function meaningful(value: string | undefined): string {
  const text = (value ?? "").trim();
  return text === "-" || text === "—" ? "" : text;
}
