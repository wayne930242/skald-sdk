"use client";

import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Suspense, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { FateAspectActionProps } from "../play/slots";
import { FateInvokeDialog } from "./invoke-dialog";
import { FateTableInvokeDialog } from "../table/table-invoke-dialog";
import { fateTableAspectKey } from "../table/table-rolls";
import { useFatePlay } from "../play/play-context";
import { FateRollMessages } from "./roll-messages";
import { useFateRolls } from "./use-fate-rolls";

function Invoke({ aspect, name }: FateAspectActionProps) {
  const t = useTranslations("fatePlay.aspects");
  const rolls = useFateRolls();
  const card = useFatePlay();
  const [open, setOpen] = useState(false);
  const hint = useId();
  // Nothing to invoke on yet, or the result is settled: the button stays focusable and says why.
  const blocked = !rolls.tray ? "noRoll" : rolls.tray.settled ? "settled" : null;
  const reason = blocked ? t(`invokeBlocked.${blocked}`) : null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        disabled={!rolls.editable}
        aria-disabled={reason || rolls.busy ? true : undefined}
        aria-describedby={reason ? hint : undefined}
        aria-label={t("invokeNamed", { name })}
        title={reason ?? undefined}
        onClick={() => {
          if (!reason && !rolls.busy && rolls.editable) setOpen(true);
        }}
        data-fate-invoke={aspect.id}
      >
        {t("invoke")}
      </Button>
      {reason && <span id={hint} className="sr-only">{reason}</span>}
      {open && (rolls.tray?.root.kind === "table"
        ? <FateTableInvokeDialog rolls={rolls} card={card} effect="plus2"
            preselect={fateTableAspectKey({ kind: "character", characterId: rolls.tray.snapshot.characterId, aspectId: aspect.id })} onClose={() => setOpen(false)} />
        : <FateInvokeDialog rolls={rolls} effect="plus2" preselect={aspect.id} onClose={() => setOpen(false)} />)}
    </>
  );
}

function Inert({ name }: FateAspectActionProps) {
  const t = useTranslations("fatePlay.aspects");
  return <Button type="button" variant="outline" size="sm" disabled aria-label={t("invokeNamed", { name })}>{t("invoke")}</Button>;
}

/**
 * An aspect card's 援引 (slot `AspectInvoke`, frame 03): opens the invoke picker for the latest
 * roll with this aspect already chosen (its free invoke first, else a fate point). Before a roll it
 * explains that a roll comes first; on a read-only sheet it is disabled.
 */
export function FateAspectInvoke(props: FateAspectActionProps) {
  return (
    <Suspense fallback={<Inert {...props} />}>
      <FateRollMessages>
        <Invoke {...props} />
      </FateRollMessages>
    </Suspense>
  );
}
