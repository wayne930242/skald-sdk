"use client";

import type { CocArmorField } from "@skald/types/schema";
import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";
import {
  useSchema,
  useFieldValue,
  useFieldSetter,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import {
  LABEL_VALUE_GRID_PRINT,
  LABEL_VALUE_GRID_WEB,
} from "@skald/sheet-sdk/modules/character/ui/renderer/primitives/field-grids";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";

interface ArmorData {
  armorType?: string;
  armorValue?: string;
  shieldType?: string;
  shieldType2?: string;
  shieldValue?: string;
  shieldValue2?: string;
}

export function CocArmorFieldRenderer({
  field,
}: FieldRendererProps<CocArmorField>) {
  const value = (useFieldValue<ArmorData>(field.id) || {}) as ArmorData;
  const setValue = useFieldSetter();
  const { editable, viewMode } = useSchema();
  const tArmor = useTranslations("armor");
  const isWeb = viewMode === "web";
  const [shieldDamage = "", shieldArmor = ""] = (value.shieldValue || "").split("/");
  const [shieldDamage2 = "", shieldArmor2 = ""] = (value.shieldValue2 || "").split("/");

  const update = (key: keyof ArmorData, next: string) => {
    setValue(field.id, {
      ...value,
      [key]: next,
    });
  };

  const updateShieldPair = (nextDamage: string, nextArmor: string) => {
    update("shieldValue", `${nextDamage}/${nextArmor}`);
  };
  const updateShieldPair2 = (nextDamage: string, nextArmor: string) => {
    update("shieldValue2", `${nextDamage}/${nextArmor}`);
  };

  return (
    <div className={cn("space-y-1 text-center", isWeb && "space-y-2")}>
      <div
        className={cn(
          "grid gap-2 items-end min-w-0",
          LABEL_VALUE_GRID_PRINT,
          isWeb && LABEL_VALUE_GRID_WEB,
        )}
      >
        <div className={cn("uppercase tracking-wide text-muted-foreground min-w-0 truncate text-center", isWeb ? "text-xs" : "text-3xs")}>
          {tArmor("armorType")}
        </div>
        <div className={cn("uppercase tracking-wide text-muted-foreground text-center", isWeb ? "text-xs" : "text-3xs")}>
          {tArmor("value")}
        </div>
      </div>
      <div
        className={cn(
          "grid gap-2 items-center min-w-0",
          LABEL_VALUE_GRID_PRINT,
          isWeb && LABEL_VALUE_GRID_WEB,
        )}
      >
        <ImeTextInput
          type="text"
          autoComplete="off"
          value={value.armorType || ""}
          readOnly={!editable}
          onValueChange={(nextValue) => update("armorType", nextValue)}
          className={cn(
            "bg-transparent outline-none border-b border-border focus:border-foreground px-1 w-full min-w-0 text-center",
            isWeb ? "text-sm py-1" : "text-2xs py-0.5",
            !editable && "pointer-events-none",
          )}
        />
        <ImeTextInput
          type="text"
          autoComplete="off"
          integerArrows
          min={0}
          value={value.armorValue || ""}
          readOnly={!editable}
          onValueChange={(nextValue) => update("armorValue", nextValue)}
          className={cn(
            "bg-transparent outline-none border-b border-border focus:border-foreground px-1 text-center w-full min-w-0",
            isWeb ? "text-sm py-1" : "text-2xs py-0.5",
            !editable && "pointer-events-none",
          )}
        />
      </div>
      <div
        className={cn(
          "grid gap-2 items-end pt-1 min-w-0",
          LABEL_VALUE_GRID_PRINT,
          isWeb && LABEL_VALUE_GRID_WEB,
        )}
      >
        <div className={cn("uppercase tracking-wide text-muted-foreground min-w-0 truncate text-center", isWeb ? "text-xs" : "text-3xs")}>
          {tArmor("shieldType")}
        </div>
        <div className={cn("uppercase tracking-wide text-muted-foreground text-center", isWeb ? "text-xs" : "text-3xs")}>
          {tArmor("dmgArmor")}
        </div>
      </div>
      <div
        className={cn(
          "grid gap-2 items-center min-w-0",
          LABEL_VALUE_GRID_PRINT,
          isWeb && LABEL_VALUE_GRID_WEB,
        )}
      >
        <ImeTextInput
          type="text"
          autoComplete="off"
          value={value.shieldType || ""}
          readOnly={!editable}
          onValueChange={(nextValue) => update("shieldType", nextValue)}
          className={cn(
            "bg-transparent outline-none border-b border-border focus:border-foreground px-1 w-full min-w-0 text-center",
            isWeb ? "text-sm py-1" : "text-2xs py-0.5",
            !editable && "pointer-events-none",
          )}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-1 items-center min-w-0">
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={shieldDamage}
            readOnly={!editable}
            onValueChange={(nextValue) => updateShieldPair(nextValue, shieldArmor)}
            className={cn(
              "bg-transparent outline-none border-b border-border focus:border-foreground px-1 text-center w-full min-w-0",
              isWeb ? "text-sm py-1" : "text-2xs py-0.5",
              !editable && "pointer-events-none",
            )}
          />
          <span className={cn("text-muted-foreground", isWeb ? "text-sm" : "text-2xs")}>/</span>
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={shieldArmor}
            readOnly={!editable}
            onValueChange={(nextValue) => updateShieldPair(shieldDamage, nextValue)}
            className={cn(
              "bg-transparent outline-none border-b border-border focus:border-foreground px-1 w-full min-w-0 text-center",
              isWeb ? "text-sm py-1" : "text-2xs py-0.5",
              !editable && "pointer-events-none",
            )}
          />
        </div>
      </div>
      <div
        className={cn(
          "grid gap-2 items-center min-w-0",
          LABEL_VALUE_GRID_PRINT,
          isWeb && LABEL_VALUE_GRID_WEB,
        )}
      >
        <ImeTextInput
          type="text"
          autoComplete="off"
          value={value.shieldType2 || ""}
          readOnly={!editable}
          onValueChange={(nextValue) => update("shieldType2", nextValue)}
          className={cn(
            "bg-transparent outline-none border-b border-border focus:border-foreground px-1 w-full min-w-0 text-center",
            isWeb ? "text-sm py-1" : "text-2xs py-0.5",
            !editable && "pointer-events-none",
          )}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-1 items-center min-w-0">
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={shieldDamage2}
            readOnly={!editable}
            onValueChange={(nextValue) => updateShieldPair2(nextValue, shieldArmor2)}
            className={cn(
              "bg-transparent outline-none border-b border-border focus:border-foreground px-1 text-center w-full min-w-0",
              isWeb ? "text-sm py-1" : "text-2xs py-0.5",
              !editable && "pointer-events-none",
            )}
          />
          <span className={cn("text-muted-foreground", isWeb ? "text-sm" : "text-2xs")}>/</span>
          <ImeTextInput
            type="text"
            autoComplete="off"
            integerArrows
            min={0}
            value={shieldArmor2}
            readOnly={!editable}
            onValueChange={(nextValue) => updateShieldPair2(shieldDamage2, nextValue)}
            className={cn(
              "bg-transparent outline-none border-b border-border focus:border-foreground px-1 w-full min-w-0 text-center",
              isWeb ? "text-sm py-1" : "text-2xs py-0.5",
              !editable && "pointer-events-none",
            )}
          />
        </div>
      </div>
    </div>
  );
}
