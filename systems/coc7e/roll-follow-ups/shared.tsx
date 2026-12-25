"use client";

import type { ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { RollFollowUpCharacter } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { useAppliedChanges as useKitChanges } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/applied-changes";
import { AppliedRow as KitAppliedRow } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/parts";
import type { FollowUpStore } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/state";

export { useBusy } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/applied-changes";
export { ACTION_BUTTON_CLASS, PromptBox } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/parts";
export { useFollowUpState, type FollowUpStore } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/state";

/** Success levels of a CoC check that count as a success. */
export const SUCCESS_LEVELS: ReadonlySet<string> = new Set(["critical", "extreme", "hard", "regular"]);

export function useAppliedChanges(character: RollFollowUpCharacter, store: FollowUpStore) {
  const t = useTranslations("cocFollowUp");
  return useKitChanges(character, store, () => toast.error(t("failed")));
}

export function AppliedRow(props: Omit<ComponentProps<typeof KitAppliedRow>, "marker" | "undoLabel">) {
  const t = useTranslations("cocFollowUp");
  return <KitAppliedRow {...props} marker="coc" undoLabel={t(props.undone ? "undone" : "undo")} />;
}
