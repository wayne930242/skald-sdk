"use client";

import { useTranslations } from "next-intl";
import { withoutSetupPending } from "@skald/sheet-sdk/lib/characters/setup-pending";
import { useSheetMode } from "@skald/sheet-sdk/modules/character/ui/renderer/sheet-mode";
import { useCocPlay } from "./play-context";

/**
 * Edit mode's banner. A card still being built (`ui.setupPending`) gets 完成建立 for its owner:
 * this tab clearing the flag ends setup, and the sheet runtime switches this tab to play.
 */
export function EditBanner() {
  const t = useTranslations("cocPlay.edit");
  const mode = useSheetMode();
  const { model, editable, ownsCharacter, update } = useCocPlay();
  if (mode !== "edit") return null;
  // 只有卡主本人能結束建立：GM 或其他能改卡的人看到一般的編輯提示
  const pending = model.setupPending && editable && ownsCharacter;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm" role="status" data-coc-edit-banner>
      <p className="min-w-0 flex-1">{pending ? t("setup") : t("banner")}</p>
      {pending && (
        <button
          type="button"
          onClick={() => update(withoutSetupPending)}
          className="min-h-10 shrink-0 rounded-full bg-foreground px-4 font-medium text-background"
        >
          {t("finish")}
        </button>
      )}
    </div>
  );
}
