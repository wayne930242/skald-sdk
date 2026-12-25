"use client";

import * as React from "react";
import type { CocSkillField } from "@skald/types/schema";
import {
  useSchema,
  useFieldValue,
  useFieldSetter,
  useFieldBlur,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { evaluateFormulaSource } from "@skald/formula";
import { buildCharacterFormulaValues } from "@skald/sheet-sdk/modules/sheet-schema";
import { SkillInput } from "@skald/sheet-sdk/modules/character/ui/fields";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useRollHandler } from "@skald/sheet-sdk/modules/character/ui/renderer/hooks";
import type { DeclaredDifficulty, DiceVisibility } from "@skald/dice";

export function CocSkillFieldRenderer({
  field,
}: FieldRendererProps<CocSkillField>) {
  const value = useFieldValue<number>(field.id);
  const setValue = useFieldSetter();
  const onBlur = useFieldBlur();
  const { editable, data } = useSchema();
  const improved = useFieldValue<boolean>(`${field.id}_improved`);
  const specializationName = useFieldValue<string>(`${field.id}_name`);
  const rollHandler = useRollHandler({ system: "coc7" });

  const handleRoll = React.useCallback(
    (
      skillName: string,
      targetValue: number,
      bonusDice: number,
      difficulty: DeclaredDifficulty = "regular",
      visibility?: DiceVisibility,
    ) => {
      rollHandler?.rollSkill(
        skillName,
        targetValue,
        {},
        bonusDice ? { cocBonusDice: bonusDice } : {},
        { difficulty, ...(visibility && { visibility }) },
      );
    },
    [rollHandler],
  );

  const base = React.useMemo(() => {
    if (typeof field.baseValue === "number") return field.baseValue;
    const result = evaluateFormulaSource({
      formulaId: `coc7e.skill.${field.id}.base-value`,
      source: field.baseValue,
      resultType: "number",
      character: buildCharacterFormulaValues(data),
    });
    if (result.status === "error") {
      throw new Error(
        `Cannot compute skill base value (${result.error.category}): ${result.error.message}`,
      );
    }
    if (typeof result.value !== "number") {
      throw new Error("Skill base formula did not return a number.");
    }
    return Math.floor(result.value);
  }, [data, field.baseValue, field.id]);

  return (
    <SkillInput
      label={field.label || ""}
      value={value ?? base}
      baseValue={base}
      onChange={(newValue) => setValue(field.id, newValue)}
      onBlur={onBlur}
      improved={improved || false}
      onImprovedChange={(checked) => {
        setValue(`${field.id}_improved`, checked);
        onBlur?.();
      }}
      isSpecialization={field.isSpecialization}
      specializationName={specializationName || ""}
      onSpecializationNameChange={(name) => setValue(`${field.id}_name`, name)}
      showBase={field.showBase !== false}
      showHalf={field.showHalf !== false}
      showFifth={field.showFifth !== false}
      showImproved={field.showImproved !== false}
      editable={editable}
      onRoll={rollHandler ? handleRoll : undefined}
    />
  );
}
