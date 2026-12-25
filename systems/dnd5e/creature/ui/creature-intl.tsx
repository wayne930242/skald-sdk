"use client";

import { use, useEffect, useMemo, useState, type ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import type { EntriesRenderContext } from "../../reference/entries-renderer";
import { loadReferenceMessages } from "../../reference/load-corpus";
import { createBuiltinSource, type ResolvedReference } from "../../reference/sources";
import { TIER_A_TAG_LABELS, type TagLabel } from "../../reference/tags";
import { loadPlayMessages } from "../../sheet/play/play-messages";
import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

type Messages = Record<string, unknown>;

/** The tier A catalog (abilities, skills, tag labels, condition names): the D&D sheet's own, loaded once. */
const loadTierA = retryableLocaleLoad<Messages>((locale) => (locale === "zh-TW"
  ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/zh-TW.json")
  : import("@skald/system-dnd5e/data/dnd5e-2024/messages/en.json")
).then((module) => module.default as Messages));

const loadCreatureMessages = retryableLocaleLoad<Messages>((locale) => Promise.all([loadTierA(locale), loadReferenceMessages(locale), loadPlayMessages(locale)])
  .then(([a, reference, play]) => ({
    ability: a.ability, skill: a.skill, reference: a.reference, ref: a.ref,
    referenceUi: reference.referenceUi ?? {}, play,
  })));

/**
 * The labels a creature card and the bestiary preview read, wherever they mount (a D&D sheet, or
 * the bestiary in a session of any System): the stat block labels, abilities, skills, tag labels,
 * condition names and the card's own `play.creature.*`.
 */
export function CreatureIntl({ children }: { children: ReactNode }) {
  return (
    <PlayLoadBoundary marker="dnd" fallback={null}>
      <CreatureIntlBody>{children}</CreatureIntlBody>
    </PlayLoadBoundary>
  );
}

function CreatureIntlBody({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const own = use(loadCreatureMessages(locale));
  const messages = useMessages();
  const merged = useMemo(() => ({ ...messages, ...own }), [messages, own]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}

const srd = createBuiltinSource(new Map());

/**
 * The SRD entry of a creature ref in `locale` (never a device pack's overlay, so every reader sees
 * the same text): undefined while loading, null for a ref the corpus does not have.
 */
export function useSrdCreature(ref: string | undefined, locale: string): ResolvedReference | null | undefined {
  const [state, setState] = useState<{ key: string; value: ResolvedReference | null } | null>(null);
  const key = ref ? `${ref}\u0000${locale}` : "";
  useEffect(() => {
    if (!ref) return;
    let live = true;
    srd.resolve(ref, locale).then(
      (value) => { if (live) setState({ key, value: value && value.kind === "creature" ? value : null }); },
      () => { if (live) setState({ key, value: null }); },
    );
    return () => { live = false; };
  }, [ref, locale, key]);
  if (!ref) return null;
  return state?.key === key ? state.value : undefined;
}

function messagePath(messages: unknown, path: string): unknown {
  let current = messages;
  for (const part of path.split(".")) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** A built-in name by kind and id (conditions, languages), from the tier A catalog. */
export function useCreatureNames(): (kind: "condition" | "language", id: string) => string | undefined {
  const messages = useMessages();
  return (kind, id) => {
    const name = messagePath(messages, `ref.${kind}.${id}`);
    return typeof name === "string" ? name : undefined;
  };
}

/**
 * The stat block's render context: tag labels in the reader's language, links through `resolveRef`
 * when the host can open them, and roll buttons through `renderRoll` on the card.
 */
export function useCreatureRenderContext({ resolveRef, onOpenRef, renderRoll }: {
  resolveRef?: (candidate: string) => string | null;
  onOpenRef?: (ref: string) => void;
  renderRoll?: EntriesRenderContext["renderRoll"];
}): EntriesRenderContext {
  const t = useTranslations("reference");
  const tUi = useTranslations("referenceUi");
  const tAbility = useTranslations("ability");
  return useMemo(() => {
    const abilityName = (value: string | undefined) => {
      const key = (value ?? "").toLowerCase().slice(0, 3);
      return ["str", "dex", "con", "int", "wis", "cha"].includes(key) ? tAbility(key as never) : value ?? "";
    };
    const label = (key: TagLabel, value: string | undefined) => {
      if (key === "attack" && value) return tUi("tag.attackRoll", { value: value === "mr" ? "mr" : value });
      if (TIER_A_TAG_LABELS.has(key)) {
        if (key === "save") return t("tag.save", { ability: abilityName(value) });
        if (key === "recharge") return t("tag.recharge", { value: value ?? "6" });
        return t(`tag.${key}` as never);
      }
      if (key === "spellAttack") return undefined;
      return (tUi as (path: string, values: Record<string, string>) => string)(`tag.${key}`, { value: value ?? "" });
    };
    return {
      resolveRef: resolveRef ?? (() => null),
      ...(onOpenRef && { onOpenRef }),
      label,
      ...(renderRoll && { renderRoll }),
    };
  }, [resolveRef, onOpenRef, renderRoll, t, tUi, tAbility]);
}
