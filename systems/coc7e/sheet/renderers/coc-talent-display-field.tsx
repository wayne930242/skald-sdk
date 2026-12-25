"use client";

import * as React from "react";
import type { CocTalentDisplayField } from "@skald/types/schema";
import { useSchema } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { BoxHeaderButton } from "@skald/sheet-sdk/components/ui/box-header-button";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useCoc7eFamilyData } from "@skald/system-coc7e/sheet/hooks/use-family-data";

/** Talent item data structure (ID-based) */
interface TalentDef {
  id: string;
  category: string;
}

export function CocTalentDisplayFieldRenderer({
  field,
}: FieldRendererProps<CocTalentDisplayField>) {
  const { data, handlers, setData, setupMode } = useSchema();
  const { t } = useSchemaI18n();
  const displayFormat = field.displayFormat || "detailed";
  const maxItems = field.maxItems || 4;
  const talents = useCoc7eFamilyData().talents.talents;

  const talentsToShow = React.useMemo(() => {
    const talentsMap = new Map<string, TalentDef>(
      talents.map((talent) => [talent.id, talent]),
    );
    const selectedTalentIds = (data.selectedTalents as string[]) || [];
    return selectedTalentIds
      .slice(0, maxItems)
      .map((id) => talentsMap.get(id))
      .filter((talent): talent is TalentDef => talent !== undefined);
  }, [data.selectedTalents, maxItems, talents]);

  // Minimum height consistent with four compact List rows in print mode.
  const minHeight = 72;

  const handleOpenTalentsModal = React.useCallback(() => {
    if (handlers?.openTalentsModal && setData) {
      handlers.openTalentsModal(data, setData);
    }
  }, [handlers, data, setData]);

  if (talentsToShow.length === 0) {
    return (
      <div
        className="relative group text-3xs text-muted-foreground italic py-1"
        style={{ minHeight: `${minHeight}px` }}
      >
        {setupMode && (
          <BoxHeaderButton onClick={handleOpenTalentsModal}>
            {t("talentDisplay.pick")}
          </BoxHeaderButton>
        )}
        {t("talentDisplay.none")}
      </div>
    );
  }

  return (
    <div
      className="relative group space-y-1"
      style={{ minHeight: `${minHeight}px` }}
    >
      {setupMode && (
        <BoxHeaderButton onClick={handleOpenTalentsModal}>
          {t("talentDisplay.pick")}
        </BoxHeaderButton>
      )}
      {talentsToShow.map((talent, index) => (
        <div key={`${talent.id}-${index}`} className="text-3xs leading-tight">
          {displayFormat === "detailed" ? (
            <>
              <span className="font-medium">{t(`talent.${talent.id}.name`)}</span>
              <span className="text-muted-foreground ml-1">
                — {t(`talent.${talent.id}.description`)}
              </span>
            </>
          ) : (
            <span>{t(`talent.${talent.id}.name`)}</span>
          )}
        </div>
      ))}
    </div>
  );
}
