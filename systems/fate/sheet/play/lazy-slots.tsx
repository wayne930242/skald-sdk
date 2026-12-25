"use client";

import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Suspense, type ComponentType, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { LoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/load-boundary";
import { renewFailedLoads, retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { MUTED, SKILL_CHIP } from "./card-styles";
import type { FateAspectActionProps, FatePlaySlots, FateSkillTriggerProps } from "./slots";

function SlotError() {
  const t = useTranslations();
  return (
    <div role="alert" className={cn(MUTED, "flex flex-wrap items-center gap-2")}>
      {t("common.error")}
      <Button type="button" variant="outline" onClick={renewFailedLoads}>{t("errorPages.error.retry")}</Button>
    </div>
  );
}

/**
 * A slot fetched with its own chunk on first render, so the shell chunk carries none of it. A
 * failed chunk load shows a retry, which loads the slot's chunk and any part inside it again;
 * `pending` and `failed` let a slot keep a working look meanwhile (a skill chip as text). A slot
 * without a retry of its own comes back with any other's (`LoadBoundary`).
 */
export function lazySlot<P extends object>(
  load: () => Promise<ComponentType<P>>,
  render: { pending?: (props: P) => ReactNode; failed?: (props: P) => ReactNode } = {},
): ComponentType<P> {
  const Loaded = retryableLazy<ComponentType<P>>(() => load().then((component) => ({ default: component })));
  function Slot(props: P) {
    return (
      <LoadBoundary error={render.failed ? render.failed(props) : <SlotError />}>
        <Suspense fallback={render.pending?.(props) ?? null}>
          <Loaded {...props} />
        </Suspense>
      </LoadBoundary>
    );
  }
  return Slot;
}

/** The chip as plain text while the roll trigger loads or when it cannot. */
function PlainSkill({ skill, children }: FateSkillTriggerProps) {
  return <span className={cn(SKILL_CHIP, skill.rating >= 4 && "border-accent/60 bg-accent/15 font-semibold")}>{children}</span>;
}

/** An aspect card's action while its chunk loads or when it cannot: the same button, inert. */
function InertInvoke({ name }: FateAspectActionProps) {
  const t = useTranslations("fatePlay.aspects");
  return <Button type="button" variant="outline" size="sm" disabled aria-label={t("invokeNamed", { name })}>{t("invoke")}</Button>;
}

function InertCompel() {
  const t = useTranslations("fatePlay.aspects");
  return <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 min-w-0 max-w-full shrink whitespace-normal py-1 text-accent" disabled>{t("compel")}</Button>;
}

/**
 * The assembled B sheet (F9): every feature surface of F6–F8 behind its own dynamic import. The
 * rolls index serves every roll slot, so the tray, the triggers and the cards' invoke share one
 * chunk; the session index serves the fate point actions and the trouble card's compel.
 */
export const FATE_LAZY_PLAY_SLOTS: FatePlaySlots = {
  rollTray: lazySlot(() => import("../rolls").then((module) => module.rollTray)),
  SkillTrigger: lazySlot<FateSkillTriggerProps>(() => import("../rolls").then((module) => module.SkillTrigger), {
    pending: PlainSkill,
    failed: PlainSkill,
  }),
  AspectInvoke: lazySlot<FateAspectActionProps>(() => import("../rolls").then((module) => module.AspectInvoke), {
    pending: InertInvoke,
    failed: InertInvoke,
  }),
  AspectCompel: lazySlot<FateAspectActionProps>(() => import("../session").then((module) => module.AspectCompel), {
    pending: InertCompel,
    failed: InertCompel,
  }),
  session: lazySlot(() => import("../session").then((module) => module.FateSessionPanel)),
  stunts: lazySlot(() => import("../stunts").then((module) => module.FateStunts)),
  vitals: lazySlot(() => import("../harm/vitals-pane").then((module) => module.FateVitalsPane)),
  presets: lazySlot(() => import("../presets/presets-entry").then((module) => module.FatePresetsEntry)),
};
