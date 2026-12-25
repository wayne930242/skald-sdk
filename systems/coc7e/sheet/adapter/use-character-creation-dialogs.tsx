"use client";

import { useState, useCallback } from "react";
import { DiceRollDialog } from "@skald/sheet-sdk/modules/rolls/ui/dice/dice-roll-dialog";
import type { DiceRollResult, CheckResult, AttributeRollResult } from "@skald/dice";
import type { AgeBracket, AgeAdjustmentState } from "@skald/system-coc7e/public/types";
import { AgeAdjustmentModal } from "../age-adjustment/age-adjustment-modal";

export function useCharacterCreationDialogs() {
  // Dice Roll Dialog State
  const [isDiceDialogOpen, setIsDiceDialogOpen] = useState(false);
  const [currentDiceRoll, setCurrentDiceRoll] = useState<{
    type: "dice" | "check" | "attribute";
    result: DiceRollResult | CheckResult | AttributeRollResult;
    onAccept: (result: unknown) => void;
    onReroll: () => void;
  } | null>(null);

  // Age Adjustment Modal State
  const [isAgeAdjustmentModalOpen, setIsAgeAdjustmentModalOpen] =
    useState(false);
  const [pendingAgeBracket, setPendingAgeBracket] = useState<AgeBracket | null>(
    null,
  );
  const [pendingAgeAttributes, setPendingAgeAttributes] = useState<{
    str: number;
    con: number;
    dex: number;
    siz: number;
    app: number;
    edu: number;
  } | null>(null);
  const [pendingAgeApplyCallback, setPendingAgeApplyCallback] = useState<
    ((state: AgeAdjustmentState) => void) | null
  >(null);

  const handleOpenDiceRollDialog = useCallback(
    (
      type: "dice" | "check" | "attribute",
      result: unknown,
      onAccept: (result: unknown) => void,
      onReroll: () => void,
    ) => {
      setCurrentDiceRoll({
        type,
        result: result as DiceRollResult | CheckResult | AttributeRollResult,
        onAccept,
        onReroll,
      });
      setIsDiceDialogOpen(true);
    },
    [],
  );

  const handleOpenAgeAdjustmentModal = useCallback(
    (
      bracket: AgeBracket,
      currentAttributes: {
        str: number;
        con: number;
        dex: number;
        siz: number;
        app: number;
        edu: number;
      },
      onApply: (state: AgeAdjustmentState) => void,
    ) => {
      setPendingAgeBracket(bracket);
      setPendingAgeAttributes(currentAttributes);
      // Store callback in a ref-like pattern to avoid closure issues
      setPendingAgeApplyCallback(() => onApply);
      setIsAgeAdjustmentModalOpen(true);
    },
    [],
  );

  const handleCloseDiceDialog = useCallback(() => {
    setIsDiceDialogOpen(false);
    setCurrentDiceRoll(null);
  }, []);

  const handleCloseAgeAdjustmentModal = useCallback(() => {
    setIsAgeAdjustmentModalOpen(false);
    setPendingAgeBracket(null);
    setPendingAgeAttributes(null);
    setPendingAgeApplyCallback(null);
  }, []);

  const handleAgeAdjustmentApply = useCallback(
    (state: AgeAdjustmentState) => {
      if (pendingAgeApplyCallback) {
        pendingAgeApplyCallback(state);
      }
      handleCloseAgeAdjustmentModal();
    },
    [pendingAgeApplyCallback, handleCloseAgeAdjustmentModal],
  );

  const diceRollDialog = currentDiceRoll && (
    <DiceRollDialog
      open={isDiceDialogOpen}
      onOpenChange={(open) => !open && handleCloseDiceDialog()}
      type={currentDiceRoll.type}
      result={currentDiceRoll.result}
      onAccept={(result) => {
        currentDiceRoll.onAccept(result);
        handleCloseDiceDialog();
      }}
      onReroll={currentDiceRoll.onReroll}
      onReject={handleCloseDiceDialog}
    />
  );

  const ageAdjustmentDialog = pendingAgeBracket && pendingAgeAttributes && (
    <AgeAdjustmentModal
      open={isAgeAdjustmentModalOpen}
      onOpenChange={(open) => !open && handleCloseAgeAdjustmentModal()}
      bracket={pendingAgeBracket}
      currentAttributes={pendingAgeAttributes}
      onApply={handleAgeAdjustmentApply}
    />
  );

  return {
    handleOpenDiceRollDialog,
    handleOpenAgeAdjustmentModal,
    diceRollDialog,
    ageAdjustmentDialog,
  };
}
