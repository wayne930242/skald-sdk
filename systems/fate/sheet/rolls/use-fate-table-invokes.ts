"use client";

import { useTranslations } from "next-intl";
import { FATE_INVOKE_BONUS } from "../../domain/invoke";
import { sendFateTableInvoke, type FateTableInvokeRequest } from "../table/table-rolls";
import type { FateTableMode } from "../table/use-fate-table";
import { fateRollDeps } from "./fate-roll-deps";
import { lockFateRoll, patchFateTrayRoll, setFateTableFailure, unlockFateRoll, useFateRollStore, type FateTableRollFailure, type FateTrayRoll } from "./roll-store";

/** A table invoke: committed by the table, or why not (the table's code, or a local guard). */
export type FateTableInvokeResult =
  | { ok: true }
  | { ok: false; reason: FateTableRollFailure | "busy" | "noRoll" | "settled" | "editMode" };

/**
 * The invokes on a character's last roll at an active table. The roll is the character-scoped
 * store's, so the sheet's tray and 形象 invoke on the same one.
 */
export function useFateTableInvokes(scope: string, table: FateTableMode, structural: boolean) {
  const t = useTranslations("fateRolls");
  const tray = useFateRollStore((state) => state.rolls[scope]);
  const busy = useFateRollStore((state) => state.busy[scope] === true);

  /**
   * One invoke on a table root: the table pays (wallet, GM pool or a held free invoke), applies +2
   * or its own reroll and posts the follow-up, all at once; the tray then shows the table's faces.
   * An unknown outcome keeps the operation, so `confirmAtTable` resends it unchanged.
   */
  const sendAtTable = async (
    current: FateTrayRoll, request: FateTableInvokeRequest, operationId: string,
  ): Promise<FateTableInvokeResult> => {
    if (table.kind !== "table" || current.root.kind !== "table" || table.link.tableId !== current.root.tableId) {
      setFateTableFailure(scope, "readOnly");
      return { ok: false, reason: "readOnly" };
    }
    setFateTableFailure(scope, undefined);
    const label = t("chat.followUp", { skill: current.skillLabel, effect: t(`chat.effect.${request.effect}`), tag: current.tag });
    const outcome = await sendFateTableInvoke({ port: table.link.port, root: current.root, request, operationId, label, wait: fateRollDeps().wait });
    const rootRollId = current.snapshot.rootRollId;
    if (!outcome.ok) {
      setFateTableFailure(scope, outcome.code);
      patchFateTrayRoll(scope, rootRollId, (tray) => ({
        ...tray,
        // Unknown: keep it to resend as is; refused: nothing was paid.
        tablePending: outcome.code === "unavailable" ? { operationId, request } : undefined,
      }));
      return { ok: false, reason: outcome.code };
    }
    const { faces, rollRevision } = outcome.value;
    const payment = request.source === "grant" ? "free" as const : "paid" as const;
    patchFateTrayRoll(scope, rootRollId, (tray) => {
      if (tray.root.kind !== "table") return tray;
      const parent = tray.snapshot;
      const snapshot = {
        ...parent,
        resultId: operationId,
        parentResultId: parent.resultId,
        faces,
        modifiers: [...parent.modifiers, {
          kind: "invoke" as const, aspectId: request.aspectKey, payment, effect: request.effect, operationId,
          value: request.effect === "plus2" ? FATE_INVOKE_BONUS : 0,
        }],
      };
      return {
        ...tray,
        snapshot,
        root: { ...tray.root, revision: rollRevision },
        revisions: [...tray.revisions, { operationId, request: { aspectId: request.aspectKey, payment, effect: request.effect }, parent, status: "posted" }],
        tableLabels: { ...tray.tableLabels, [request.aspectKey]: request.label },
        tablePending: undefined,
      };
    });
    table.link.refresh();
    return { ok: true };
  };

  const invokeAtTable = async (request: FateTableInvokeRequest): Promise<FateTableInvokeResult> => {
    const current = useFateRollStore.getState().rolls[scope];
    if (!current || current.root.kind !== "table") return { ok: false, reason: "noRoll" };
    if (structural) return { ok: false, reason: "editMode" };
    if (current.settled) return { ok: false, reason: "settled" };
    if (current.tablePending) return { ok: false, reason: "busy" };
    if (!lockFateRoll(scope)) return { ok: false, reason: "busy" };
    try {
      return await sendAtTable(current, request, fateRollDeps().operationId());
    } finally {
      unlockFateRoll(scope);
    }
  };

  /** Resend the table invoke whose outcome is unknown, with its operation ID: it lands at most once. */
  const confirmAtTable = async (): Promise<FateTableInvokeResult> => {
    const current = useFateRollStore.getState().rolls[scope];
    const pending = current?.tablePending;
    if (!current || !pending) return { ok: false, reason: "noRoll" };
    if (!lockFateRoll(scope)) return { ok: false, reason: "busy" };
    try {
      return await sendAtTable(current, pending.request, pending.operationId);
    } finally {
      unlockFateRoll(scope);
    }
  };

  return { tray, busy, table, structural, invokeAtTable, confirmAtTable };
}

export type FateTableInvokes = ReturnType<typeof useFateTableInvokes>;
