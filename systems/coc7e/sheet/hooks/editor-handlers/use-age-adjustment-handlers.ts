import { useCallback } from "react";
import type { LoadedSystem } from "@skald/types/system";
import { recomputeDerivedSkillBases } from "../../../domain/derived-skill-bases";
import type { EditorHandler } from "@skald/sheet-sdk/modules/sheet-schema";
import type { AgeAdjustmentAttributes, UseCoC7eHandlersOptions, AgeAdjustmentState, AgeBracket } from "@skald/system-coc7e/public/types";
import { getAgeBracket, needsAgeAdjustment } from "../../../index";

/** The characteristics an age bracket may change. */
const ADJUSTED = ["str", "con", "dex", "siz", "app", "edu"] as const;

function valueOf(data: Record<string, unknown>, key: (typeof ADJUSTED)[number], missing: number): number {
  return (data[key] as { value: number } | undefined)?.value ?? missing;
}

/** What the dialog starts from; `missing` stands for a characteristic the card has no value for. */
function attributesOf(data: Record<string, unknown>, missing: number): AgeAdjustmentAttributes {
  const of = (key: (typeof ADJUSTED)[number]) => valueOf(data, key, missing);
  return { str: of("str"), con: of("con"), dex: of("dex"), siz: of("siz"), app: of("app"), edu: of("edu") };
}

export function useAgeAdjustmentHandlers(
  { ageBrackets, onOpenAgeAdjustmentModal }: UseCoC7eHandlersOptions,
  system?: LoadedSystem,
) {
  /**
   * Handle age change - check if adjustment is needed
   * Returns information about whether adjustment is needed and the bracket
   */
  const handleAgeChange = useCallback(
    (newAge: number): { needsAdjustment: boolean; bracket?: AgeBracket } => {
      if (!ageBrackets) {
        return { needsAdjustment: false };
      }

      const bracket = getAgeBracket(newAge, ageBrackets);
      if (!bracket || !needsAgeAdjustment(bracket)) {
        return { needsAdjustment: false };
      }

      return {
        needsAdjustment: true,
        bracket,
      };
    },
    [ageBrackets],
  );

  /**
   * Apply age adjustment to character data
   */
  const applyAgeAdjustment = useCallback(
    (
      state: AgeAdjustmentState,
      currentData: Record<string, unknown>,
    ): Record<string, unknown> => {
      const updates: Record<string, unknown> = {};
      const reductions: Record<(typeof ADJUSTED)[number], number | undefined> = {
        str: state.strReduction,
        con: state.conReduction,
        dex: state.dexReduction,
        // Only the youngest bracket lowers SIZ and EDU.
        siz: state.sizReduction,
        app: state.appReduction,
        edu: state.eduReduction,
      };
      for (const key of ADJUSTED) {
        const points = reductions[key];
        if (!points || points <= 0) continue;
        updates[key] = {
          ...(currentData[key] as Record<string, unknown>),
          value: Math.max(0, valueOf(currentData, key, 0) - points),
        };
      }

      const eduGain = state.eduImprovementResults.reduce((total, check) => total + check.gain, 0);
      if (eduGain > 0) {
        const edu = (updates.edu ?? currentData.edu) as Record<string, unknown> | undefined;
        updates.edu = { ...edu, value: Math.min(99, valueOf({ edu }, "edu", 0) + eduGain) };
      }

      // Store the adjustment state for reference
      updates.ageAdjustment = state;

      const next = { ...currentData, ...updates };
      return system ? recomputeDerivedSkillBases(next, system) : next;
    },
    [system],
  );

  /** Opens the dialog for a bracket; its result is written over the card as it is by then. */
  const openDialog = useCallback(
    (bracket: AgeBracket, attributes: AgeAdjustmentAttributes, setData: Parameters<EditorHandler>[1]) => {
      onOpenAgeAdjustmentModal?.(bracket, attributes, (state) => setData((card) => applyAgeAdjustment(state, card)));
    },
    [onOpenAgeAdjustmentModal, applyAgeAdjustment],
  );

  /** The age field changed: offers the dialog once, when the new age needs an adjustment. */
  const onAgeChange: EditorHandler = useCallback(
    (data, setData) => {
      const adjusted = data.ageAdjustment as AgeAdjustmentState | undefined;
      if (typeof data.age !== "number" || adjusted?.applied) return;
      const { bracket } = handleAgeChange(data.age);
      if (bracket) openDialog(bracket, attributesOf(data, 50), setData);
    },
    [handleAgeChange, openDialog],
  );

  /** The button beside the age: opens the dialog for the card's bracket, adjusted before or not. */
  const openAgeAdjustmentModal: EditorHandler = useCallback(
    (data, setData) => {
      const bracket = ageBrackets && typeof data.age === "number" ? getAgeBracket(data.age, ageBrackets) : undefined;
      if (bracket) openDialog(bracket, attributesOf(data, 0), setData);
    },
    [openDialog, ageBrackets],
  );

  return {
    onAgeChange,
    openAgeAdjustmentModal,
  };
}
