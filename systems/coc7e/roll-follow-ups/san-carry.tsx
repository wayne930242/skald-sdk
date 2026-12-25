"use client";

import { useMemo } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useTranslations } from "next-intl";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import {
  rollFollowUpResult,
  useRollFollowUpState,
  type RollFollowUpCharacter,
  type RollFollowUpProps,
} from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { cocFollowUpKind } from "./model";
import { SanFollowUp } from "./san-follow-up";
import { carriedSanChecks, SAN_SEED_KEYS } from "./san-seed";

/** The SAN checks this card carries (see `carriedSanChecks`); none for a viewer who may not write. */
export function hasCarriedSanChecks(resultId: string, character: RollFollowUpCharacter | null): boolean {
  return !!character?.writable && carriedSanChecks(useRollPanelStore.getState(), resultId, character.id).length > 0;
}

/** The SAN checks this card carries, as the desk changes; none for a viewer who may not write. */
export function useCarriedSanChecks(resultId: string, character: RollFollowUpCharacter | null): string[] {
  const ids = useRollPanelStore((desk) => (character?.writable ? carriedSanChecks(desk, resultId, character.id).join(" ") : ""));
  return useMemo(() => (ids ? ids.split(" ") : []), [ids]);
}

/**
 * The SAN checks a newer roll took the card from before their follow-up showed: each
 * one's follow-up, on this card, so its picked loss is still rolled and applied once (the claim on
 * `auto` keeps it once) and its result, INT prompt and undo stay in reach while this card shows.
 */
export function CarriedSanChecks({ ids, result, character, system }: Pick<RollFollowUpProps, "result" | "system" | "capabilities"> & {
  ids: readonly string[];
  character: RollFollowUpCharacter;
}) {
  return ids.map((id) => (
    <CarriedSanCheck key={id} entryId={id} carriedTo={result.id} character={character} system={system} />
  ));
}

function CarriedSanCheck({ entryId, carriedTo, character, system }: Pick<RollFollowUpProps, "system"> & {
  entryId: string;
  carriedTo: string;
  character: RollFollowUpCharacter;
}) {
  const t = useTranslations("cocFollowUp.san");
  const roll = useRollOptional();
  const entry = useRollPanelStore((desk) => desk.results.find((row) => row.id === entryId));
  const { state, updateState } = useRollFollowUpState(entryId);
  const result = useMemo(() => (entry ? rollFollowUpResult(entry) : null), [entry]);
  const kind = result && cocFollowUpKind(result, character.data);
  if (!roll || !entry || !result || kind?.kind !== "san") return null;
  const title = state[SAN_SEED_KEYS.deferred] === true
    ? t("carriedDeferred", { label: entry.label, total: entry.total, outcome: t(`outcome.${kind.outcome}`) })
    : t("carried", { label: entry.label });
  return (
    <section aria-label={title} className="space-y-2 rounded-lg border border-accent/60 p-3" data-coc-san-carried>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">{title}</p>
        {state[SAN_SEED_KEYS.deferred] === true && !state.loss && (
          <Button type="button" variant="ghost" size="sm" className="min-h-11" disabled={state.busy === true}
            onClick={() => updateState((current) => current.busy || current.loss ? current : { ...current, [SAN_SEED_KEYS.skipped]: true })}>
            {t("skip")}
          </Button>
        )}
      </div>
      <SanFollowUp
        character={character}
        system={system}
        roll={(request) => roll.rollFollowUp(entryId, request)}
        note={(note) => roll.postFollowUpNote(entryId, note)}
        state={state}
        updateState={updateState}
        outcome={kind.outcome}
        carriedTo={carriedTo}
      />
    </section>
  );
}
