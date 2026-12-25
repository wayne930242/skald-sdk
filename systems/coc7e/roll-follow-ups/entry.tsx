"use client";

import { Suspense, use, useMemo } from "react";
import { NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import type { RollFollowUpProps, RollFollowUps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { weaponExtremeParts } from "../domain/play/weapon-extreme";
import { loadCocFollowUpMessages } from "./messages";
import { cocFollowUpKind, damageBonusOf, readWeapons } from "./model";
import { DamageFollowUp } from "./damage-follow-up";
import { CarriedSanChecks, hasCarriedSanChecks, useCarriedSanChecks } from "./san-carry";
import { ExtremeDamageFollowUp } from "./extreme-follow-up";
import { SanFollowUp } from "./san-follow-up";

function CocRollFollowUp(props: RollFollowUpProps) {
  const locale = useLocale();
  const messages = useMessages();
  const own = use(loadCocFollowUpMessages(locale));
  const merged = useMemo(() => ({ ...messages, cocFollowUp: own }), [messages, own]);
  const kind = cocFollowUpKind(props.result, props.character?.data);
  const carried = useCarriedSanChecks(props.result.id, props.character);
  if (!props.character || (!kind && carried.length === 0)) return null;
  const followUp = !kind ? null : kind.kind === "san" ? (
    <SanFollowUp {...props} character={props.character} outcome={kind.outcome} />
  ) : kind.kind === "damage" ? (
    <DamageFollowUp {...props} character={props.character} />
  ) : (
    <ExtremeDamageFollowUp {...props} character={props.character} weaponId={kind.weaponId} />
  );
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {carried.length === 0 ? followUp : (
        <div className="space-y-3">
          <CarriedSanChecks ids={carried} result={props.result} character={props.character} system={props.system} capabilities={props.capabilities} />
          {followUp}
        </div>
      )}
    </NextIntlClientProvider>
  );
}

/**
 * CoC follow-ups under a roll desk result: SAN loss after a SAN check, the HP a damage
 * roll takes, and an Extreme hit's maximum damage with the impale roll. Every change is applied at
 * once with an undo and a chat line in a table.
 * A SAN check whose own card a newer roll took before its loss was applied rides on that card.
 */
export const coc7eFamilyRollFollowUps: RollFollowUps = {
  matches(result, character, system) {
    // A SAN check whose loss still waits rides on this newer card
    if (hasCarriedSanChecks(result.id, character)) return true;
    const kind = cocFollowUpKind(result, character?.data);
    if (!kind || !character) return false;
    if (kind.kind !== "extreme") return true;
    const weapon = readWeapons(character.data).find((row) => row.id === kind.weaponId);
    return !!weapon && !!weaponExtremeParts(weapon, damageBonusOf(system, character.data), 0);
  },
  Component(props) {
    return (
      <Suspense fallback={null}>
        <CocRollFollowUp {...props} />
      </Suspense>
    );
  },
};
