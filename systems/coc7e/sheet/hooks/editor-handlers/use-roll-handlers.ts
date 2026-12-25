import { useCallback } from "react";
import type { EditorHandler } from "@skald/sheet-sdk/modules/sheet-schema";
import { rollAttribute, rollAllAttributes, performCheck } from "@skald/dice";
import type { AttributeRollResult, CheckResult } from "@skald/dice";
import type { UseCoC7eHandlersOptions } from "@skald/system-coc7e/public/types";

export function useRollHandlers(
  onOpenDiceRollDialog: UseCoC7eHandlersOptions["onOpenDiceRollDialog"],
) {
  const rollSingleAttribute: EditorHandler = useCallback(
    (data, setData) => {
      const attributeId = data._rollAttributeId as string | undefined;
      if (!attributeId) return;

      const result = rollAttribute(attributeId);
      if (!result) return;

      const handleAccept = (acceptedResult: unknown) => {
        const attrResult = acceptedResult as AttributeRollResult;
        setData((prev) => ({
          ...prev,
          [attributeId]: {
            ...(prev[attributeId] as Record<string, unknown>),
            value: attrResult.finalValue,
          },
          _rollAttributeId: undefined,
        }));
      };

      const handleReroll = () => {
        const newResult = rollAttribute(attributeId);
        if (!newResult) return;
        if (onOpenDiceRollDialog) {
          onOpenDiceRollDialog(
            "attribute",
            newResult,
            handleAccept,
            handleReroll,
          );
        }
      };

      if (onOpenDiceRollDialog) {
        onOpenDiceRollDialog("attribute", result, handleAccept, handleReroll);
      }
    },
    [onOpenDiceRollDialog],
  );

  const rollAllAttributesHandler: EditorHandler = useCallback(
    (data, setData) => {
      const results = rollAllAttributes();

      const handleAccept = (acceptedResults: unknown) => {
        const attrResults = acceptedResults as AttributeRollResult[];
        setData((prev) => {
          const updates: Record<string, unknown> = {};
          for (const result of attrResults) {
            updates[result.attribute.id] = {
              ...(prev[result.attribute.id] as Record<string, unknown>),
              value: result.finalValue,
            };
          }
          return {
            ...prev,
            ...updates,
            pendingAttributeRolls: undefined,
          };
        });
      };

      const handleReroll = () => {
        const newResults = rollAllAttributes();
        if (onOpenDiceRollDialog) {
          onOpenDiceRollDialog(
            "attribute",
            newResults,
            handleAccept,
            handleReroll,
          );
        }
      };

      // Store results in data for dialog to consume
      setData((prev) => ({
        ...prev,
        pendingAttributeRolls: results,
      }));

      if (onOpenDiceRollDialog) {
        onOpenDiceRollDialog("attribute", results, handleAccept, handleReroll);
      }
    },
    [onOpenDiceRollDialog],
  );

  const performSkillCheckHandler: EditorHandler = useCallback(
    (data, setData) => {
      const skillId = data._checkSkillId as string | undefined;
      const skills = data.skills as
        | Array<{ id: string; value: number }>
        | undefined;

      if (!skillId || !skills) return;

      const skill = skills.find((s) => s.id === skillId);
      if (!skill) return;

      const result = performCheck(skill.value);

      const handleAccept = (acceptedResult: unknown) => {
        const checkResult = acceptedResult as CheckResult;
        // Store check result in history or state as needed
        setData((prev) => ({
          ...prev,
          lastCheckResult: checkResult,
          _checkSkillId: undefined,
        }));
      };

      const handleReroll = () => {
        const newResult = performCheck(skill.value);
        if (onOpenDiceRollDialog) {
          onOpenDiceRollDialog("check", newResult, handleAccept, handleReroll);
        }
      };

      if (onOpenDiceRollDialog) {
        onOpenDiceRollDialog("check", result, handleAccept, handleReroll);
      }
    },
    [onOpenDiceRollDialog],
  );

  return {
    rollSingleAttribute,
    rollAllAttributesHandler,
    performSkillCheckHandler,
  };
}
