"use client";

import type { RollConfig } from "@skald/dice/roll-expression";
import { useTranslations } from "next-intl";
import { useFieldChanges } from "./field-changes";
import { useSchemaData } from "./schema-context";
import { useRollData } from "./roll-data-context";
import {
  RollableField as RollControlField,
  useRollAction as useRollControlAction,
  type RollActionOptions,
  type RollableFieldProps,
} from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";

export type { RollActionOptions };

/**
 * What a roll's `changes` do before it is made. Undefined for a roll without them, and for a viewer
 * who cannot edit the sheet: that roll changes nothing.
 */
function useRollChanges(roll: RollConfig | string | boolean | undefined): RollActionOptions["beforeRoll"] {
  const change = useFieldChanges();
  const changes = typeof roll === "object" ? roll.changes : undefined;
  if (!change || !changes?.length) return undefined;
  return () => {
    const applied = change(changes);
    return applied && applied.undo;
  };
}

export function useRollAction(
  roll: RollConfig | string | boolean | undefined,
  fieldLabel: string | undefined,
  actionOptions?: RollActionOptions,
) {
  const beforeRoll = useRollChanges(roll);
  return useRollControlAction(useRollData(useSchemaData()), roll, fieldLabel, { ...actionOptions, beforeRoll });
}

export function RollableField(props: RollableFieldProps) {
  const t = useTranslations("characters.derived");
  // B-023: a template form's computed value has no input to edit; say why its dice button does nothing
  const editHint = props.fieldType === "computed" ? t("fixed") : undefined;
  const beforeRoll = useRollChanges(props.roll);
  return <RollControlField {...props} beforeRoll={beforeRoll} editHint={editHint} data={useRollData(useSchemaData())} />;
}
