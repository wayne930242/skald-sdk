"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { buildFormulaContext } from "../../../domain/coc-default-skills";
import { COC_PLAY_PATHS as paths } from "../../../domain/play/paths";
import { readPath } from "../../../domain/play/vitals";
import { useCocPlay } from "../play-context";
import { SheetsCatalog } from "./sheets-catalog";
import { rollCheck } from "./sheet-rolls";
import { toastWithUndo, useSheetWrites } from "./sheet-writes";

/** The dying notice: loaded only while the card is dying. */
export default function DyingNotice() {
  return (
    <SheetsCatalog>
      <Notice />
    </SheetsCatalog>
  );
}

/**
 * Under the vitals while the investigator is dying: CON at the end of every round, or every hour
 * once First Aid stabilized them. 擲 CON rolls it through the sheet's
 * roll path; 已穩定 records the First Aid (undo in the toast). Medicine then ends dying from the HP
 * sheet's 回復.
 */
function Notice() {
  const t = useTranslations("cocSheets.dying");
  const sheets = useTranslations("cocSheets");
  const { data } = useCocPlay();
  const writes = useSheetWrites();
  const rollContext = useRollOptional();
  const [rolling, setRolling] = useState(false);
  const stabilized = readPath(data, paths.stabilized) === true;
  const con = buildFormulaContext(data).con ?? 0;

  const roll = async () => {
    if (!rollContext || rolling) return;
    setRolling(true);
    try {
      await rollCheck(rollContext, con, t("conLabel"), "con");
    } finally {
      setRolling(false);
    }
  };
  const stabilize = () => {
    const changes = writes.apply({ [paths.stabilized]: true });
    if (changes.length > 0) toastWithUndo(t("stabilizedToast"), sheets("undo"), () => writes.undo(changes));
  };

  return (
    <section
      role="status"
      className="space-y-2 rounded-2xl border border-red-500/60 bg-red-500/10 p-4"
      aria-label={t(stabilized ? "stableTitle" : "title")}
      data-coc-dying-notice
      data-stabilized={stabilized || undefined}
    >
      <p className="text-lg font-semibold text-red-700 dark:text-red-300">{t(stabilized ? "stableTitle" : "title")}</p>
      <p className="text-sm">{t(stabilized ? "stableBody" : "body")}</p>
      <div className="grid grid-cols-2 gap-2">
        {rollContext && (
          <Button type="button" className="min-h-11 rounded-xl" disabled={rolling} onClick={() => void roll()} data-coc-dying-con>
            {t("rollCon", { value: con })}
          </Button>
        )}
        {writes.editable && !stabilized && (
          <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={stabilize} data-coc-dying-stabilize>
            {t("stabilize")}
          </Button>
        )}
      </div>
    </section>
  );
}
