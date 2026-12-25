"use client";

import { use, useState } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import { createStore, useStore } from "zustand";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import type { RollFollowUpProps, RollFollowUpState } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { loadCocFollowUpMessages } from "../../../roll-follow-ups/messages";
import { SanFollowUp } from "../../../roll-follow-ups/san-follow-up";
import { useCocPlay } from "../play-context";
import { useSheetNote } from "./sheet-writes";
import { SHEET_CONTENT_CLASS } from "./sheet-rolls";

const FIRST_ROLL = "firstRoll";

/** A past loss has no root roll. Its receipt lasts until the player closes this dialog. */
export default function SanRecordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { editable } = useCocPlay();
  if (!open || !editable) return null;
  return <RecordLoss onClose={() => onOpenChange(false)} />;
}

function RecordLoss({ onClose }: { onClose: () => void }) {
  const t = useTranslations("cocPlay.vitals");
  const locale = useLocale();
  const messages = useMessages();
  const catalog = use(loadCocFollowUpMessages(locale));
  const { system, data, editable } = useCocPlay();
  const { onChange, onBlur } = useSchemaStatic();
  const context = useRollOptional();
  const sheetNote = useSheetNote();
  const [receipt] = useState(() => createStore<RollFollowUpState>(() => ({})));
  const state = useStore(receipt);
  if (!onChange) return null;
  // No SAN check or synthetic result: only subsequent dice (INT, bout duration, etc.) are rolled.
  const roll: RollFollowUpProps["roll"] = async (request) => {
    if (!context) return null;
    // The loss's first roll (INT): the bout's rolls follow only from its result. It goes with the
    // receipt, so a loss undone and recorded again starts over.
    const first = receipt.getState()[FIRST_ROLL];
    const delivered = await context.executeRollWithDelivery({ expression: request.expression, target: "session" },
      request.context ?? {}, request.label, undefined, typeof first === "string" ? { consequenceOf: first } : undefined);
    if (!delivered.result) return null;
    const { entry } = delivered;
    if (first === undefined) receipt.setState({ [FIRST_ROLL]: entry.id });
    return { id: entry.id, total: entry.total, successLevel: entry.successLevel, faces: entry.rolls, sentToChat: entry.sentToChat };
  };
  return <Dialog open onOpenChange={(next) => { if (!next && !receipt.getState().busy) onClose(); }}>
    <DialogContent className={SHEET_CONTENT_CLASS}>
      <DialogTitle>{t("recordLoss")}</DialogTitle>
      <DialogDescription>{t("recordLossHint")}</DialogDescription>
      <NextIntlClientProvider locale={locale} messages={{ ...messages, cocFollowUp: catalog }}>
        <SanFollowUp outcome="unrolled" system={system} roll={roll} balanceNote={({ label, value }) => sheetNote(label, value)} state={state} updateState={(update) => receipt.setState(update, true)}
          character={{ id: context?.characterId ?? null, data, writable: editable, setField: onChange, save: async () => { await onBlur?.(); } }} />
      </NextIntlClientProvider>
    </DialogContent>
  </Dialog>;
}
