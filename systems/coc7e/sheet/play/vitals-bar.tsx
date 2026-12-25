"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { StatusChips } from "@skald/sheet-sdk/modules/character/ui/play/vitals/status-chips";
import { ValueFace } from "@skald/sheet-sdk/modules/character/ui/play/vitals/value-face";
import { VitalStepper } from "@skald/sheet-sdk/modules/character/ui/play/vitals/vital-stepper";
import { VitalsFrame } from "@skald/sheet-sdk/modules/character/ui/play/vitals/vitals-frame";
import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { useRollAction } from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";
import { useFieldRollGesture } from "@skald/sheet-sdk/modules/rolls/ui/field/use-field-roll-gesture";
import type { RollConfig } from "@skald/dice/roll-expression";
import { readPath } from "../../domain/play/vitals";
import { COC_PLAY_PATHS as paths } from "../../domain/play/paths";
import { CocRollActionsContext, type CocRollActions } from "../roll-options/roll-actions";
import { preloadCocEditors, useOpenCocEditor } from "./editor-host";
import { useCocInteraction } from "./interaction";
import { useSanFlash } from "../../roll-follow-ups/san-flash";
import { useCocPlay } from "./play-context";
import { useCocSheets } from "./play-sheets";
import { SanNoteMenu } from "./san-note-menu";
import { VitalsActions } from "./vitals-actions";
import { ChaseMovementChip } from "./chase-movement-chip";
import { clampVital, sanNote, statusMarkers, vitalPath, vitalTop, VITALS, type StatusMarker, type VitalId } from "./vitals-model";
import { retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

/** Load the SAN check sheet on the first tap, not with the play view. */
const loadSanCheckSheet = () => import("./san-check-sheet");
const SanCheckSheet = retryableLazy(loadSanCheckSheet);

type Layout = "wide" | "card";

/** Edit mode opens the current and maximum editor and marks an overridden maximum. */
function EditVitalTile({ vital, layout }: { vital: VitalId; layout: Layout }) {
  const t = useTranslations("cocPlay.vitals");
  const separator = useTranslations("cocPlay.separator");
  const open = useOpenCocEditor();
  const { model } = useCocPlay();
  const { current, max, maxOverridden } = model.vitals[vital];
  const name = t(vital);
  const label = vital === "luck" ? t("valueNoMax", { name, current }) : t("value", { name, current, max });
  return (
    <button
      type="button"
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-xl border border-dashed border-border text-left transition-colors hover:bg-muted/60",
        layout === "card" ? "items-center bg-muted/50 px-2 py-2" : "items-start px-3 py-2",
      )}
      aria-label={`${label}${maxOverridden ? `${separator("dot")}${t("overridden")}` : ""}${separator("dot")}${t("editVital", { name })}`}
      onClick={() => open({ kind: "vital", vital })}
      data-coc-vital={vital}
      data-coc-vital-edit
    >
      <span className="text-xs text-muted-foreground">{name}</span>
      <span className="flex min-h-11 items-center">
        <span className="inline-flex items-baseline gap-0.5">
          <span className={cn("font-semibold tabular-nums", layout === "card" ? "text-3xl" : "text-2xl")}>{current}</span>
          {vital !== "luck" && <span className="text-sm text-muted-foreground tabular-nums">/{max}</span>}
          {maxOverridden && <span className="ml-1 rounded bg-amber-500/15 px-1 text-xs font-medium text-amber-700 dark:text-amber-300" data-coc-overridden>{t("overridden")}</span>}
        </span>
      </span>
    </button>
  );
}

interface NumberProps { name: string; large: boolean; children: ReactNode }

/** A reader can roll, but the follow-up writes nothing. Without a roll context show the ordinary number. */
function SanNumber({ name, large, children }: NumberProps) {
  const t = useTranslations("cocPlay.vitals");
  const separator = useTranslations("cocPlay.separator");
  const canRoll = !!useRollOptional();
  const { current, max, maxOverridden } = useCocPlay().model.vitals.san;
  const [open, setOpen] = useState(false);
  // Keep it mounted after the first tap so it reopens immediately.
  const [loaded, setLoaded] = useState(false);
  // The SAN value is not a Radix trigger; restore focus to it when the sheet closes.
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const refocus = useRef(false);
  const onOpenChange = (next: boolean) => {
    if (!next) refocus.current = true;
    setOpen(next);
  };
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    buttonRef.current?.focus();
  }, [open]);
  if (!canRoll) return children;
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="flex min-h-11 min-w-16 items-center justify-center rounded-md px-1 hover:bg-muted/60"
        aria-label={`${t("value", { name, current, max })}${separator("dot")}${t("checkSan")}`}
        aria-haspopup="dialog"
        onPointerEnter={() => void loadSanCheckSheet().catch(() => {})}
        onClick={() => { setLoaded(true); setOpen(true); }}
        data-coc-vital-value="san"
        data-coc-san-check-open
      >
        <ValueFace marker="coc" current={current} max={max} large={large} overridden={maxOverridden} title={t("overridden")} />
      </button>
      {loaded && (
        <PlayLoadBoundary marker="coc" onClose={() => { onOpenChange(false); setLoaded(false); }}>
          <SanCheckSheet open={open} onOpenChange={onOpenChange} />
        </PlayLoadBoundary>
      )}
    </>
  );
}

/** Match the template's Luck check: no bonus or penalty dice. */
const LUCK_ROLL: RollConfig = { expression: "{{#coc[@luck_current]}}", bonusDice: { enabled: false } };
const LUCK_KEY = "luck_track";
/** Suppress text selection and the iOS callout on long-press without blocking scroll. */
const LONG_PRESS = "touch-manipulation select-none [-webkit-touch-callout:none]";
const preloadEditors = () => void preloadCocEditors().catch(() => {});

function LuckNumber({ name, large, children }: NumberProps) {
  const t = useTranslations("cocPlay.vitals");
  const separator = useTranslations("cocPlay.separator");
  const { values, editable, model } = useCocPlay();
  // Use starting Luck on a fresh card, and pass the same target to the options dialog.
  const current = model.vitals.luck.current;
  const data = useMemo(() => ({ ...values, luck_current: current, [LUCK_KEY]: current }), [values, current]);
  const action = useRollAction(data, LUCK_ROLL, name, { rollKey: LUCK_KEY });
  const { hasOptions, buttonProps, dialog } = useFieldRollGesture(action, name);
  const open = useOpenCocEditor();
  const rollActions = useMemo<CocRollActions | null>(() => editable
    ? { edit: () => open({ kind: "vital", vital: "luck" }, { fromPlay: true }), prepareEdit: preloadEditors }
    : null, [editable, open]);
  if (!action.canRoll) return children;
  return (
    <>
      <button
        type="button"
        className={cn("flex min-h-11 min-w-16 items-center justify-center rounded-md px-1 hover:bg-muted/60", hasOptions && LONG_PRESS)}
        aria-label={`${t("valueNoMax", { name, current })}${separator("dot")}${t("rollLuck", { name })}`}
        data-coc-vital-value="luck"
        data-coc-luck-roll
        {...buttonProps}
      >
        <span className={cn("font-semibold tabular-nums", large ? "text-3xl" : "text-2xl")}>{current}</span>
      </button>
      <CocRollActionsContext.Provider value={rollActions}>{dialog}</CocRollActionsContext.Provider>
      {action.dialog}
    </>
  );
}

/** Only a viewer who can write may open the damage or healing sheet; readers see plain HP. */
function HpNumber({ name, large, children }: NumberProps) {
  const t = useTranslations("cocPlay.vitals");
  const separator = useTranslations("cocPlay.separator");
  const { editable, model } = useCocPlay();
  const sheets = useCocSheets();
  const { current, max } = model.vitals.hp;
  const dying = model.flags.includes("dying");
  if (!editable) return children;
  return (
    <button
      type="button"
      className="flex min-h-11 min-w-16 items-center justify-center rounded-md px-1 hover:bg-muted/60"
      aria-label={`${t("value", { name, current, max })}${separator("dot")}${t("openHp")}`}
      aria-haspopup="dialog"
      onPointerEnter={() => sheets.preload("hp")}
      onPointerDown={() => sheets.preload("hp")}
      onFocus={() => sheets.preload("hp")}
      onClick={() => sheets.open("hp")}
      data-coc-vital-value="hp"
      data-coc-hp-open
    >
      <ValueFace marker="coc" current={current} max={max} large={large} className={dying ? "text-red-600 dark:text-red-400" : undefined} />
    </button>
  );
}

const FACES = { hp: HpNumber, san: SanNumber, luck: LuckNumber, mp: undefined };

function PlayVitalTile({ vital, layout }: { vital: VitalId; layout: Layout }) {
  const t = useTranslations("cocPlay.vitals");
  const { model, schema, setField, editable } = useCocPlay();
  const { current, max, maxOverridden } = model.vitals[vital];
  const name = t(vital);
  // Follow-up SAN loss belongs only to the card that rolled.
  const characterId = useRollOptional()?.characterId;
  const flash = useSanFlash(characterId, vital === "san" ? current : Number.NaN);
  const dying = vital === "hp" && model.flags.includes("dying");
  const Face = FACES[vital];
  return (
    <VitalStepper marker="coc" id={vital} name={name} layout={layout} current={current} max={vital === "luck" ? undefined : max}
      top={vitalTop(vital, max)} overridden={maxOverridden} readOnlySteps="disabled"
      onChange={editable ? (next) => setField(vitalPath(schema.fields, vital), next) : undefined}
      normalize={(value) => clampVital(vital, value, max, current)}
      tone={flash ? "flash" : dying ? "danger" : undefined}
      caption={flash ? t("justLost", { name, amount: flash.amount }) : dying ? t("dyingTile", { name }) : name}
      data-coc-san-flash={flash ? flash.amount : undefined} data-coc-dying-tile={dying || undefined}
      number={Face && ((fallback) => <Face name={name} large={layout === "card"}>{fallback}</Face>)} />
  );
}

/** HP statuses are red; SAN statuses are amber. */
const HP_FLAGS: ReadonlySet<string> = new Set(["majorWound", "unconscious", "dying"]);

function StatusRow() {
  const t = useTranslations("cocPlay.vitals");
  const { resolveI18n } = useSchemaI18n();
  const { schema, slug, model, data, editable, setField } = useCocPlay();
  const markers = statusMarkers(schema.fields, slug).map((marker) => ({
    ...marker,
    label: marker.label ? resolveI18n(marker.label) : t(`flag.${marker.id}` as "flag.lost"),
    tone: HP_FLAGS.has(marker.id) ? "risk" as const : "warn" as const,
  }));
  const toggle = (marker: StatusMarker) => {
    const on = marker.path === marker.id ? data[marker.id] === true : readPath(data, marker.path) === true;
    setField(marker.path, !on);
    // Clearing a dying state ends First Aid stabilization; a new one starts unstabilized.
    if (marker.id === "dying" && readPath(data, paths.stabilized) === true) setField(paths.stabilized, false);
  };
  return <StatusChips marker="coc" markers={markers} active={new Set(model.flags)} toggle={editable ? toggle : undefined} hint={t("markHint")} />;
}

function SanLossNote({ withThreshold }: { withThreshold: boolean }) {
  const t = useTranslations("cocPlay.vitals");
  const separator = useTranslations("cocPlay.separator");
  const { slug, data, model } = useCocPlay();
  const note = sanNote(slug, data, model.vitals.san.current, model.sanLoss);
  return (
    <SanNoteMenu loss={note.loss} label={t(`sanLoss.${note.scope}`, { loss: note.loss, threshold: note.threshold })}>
      <span className="block text-sm text-muted-foreground tabular-nums" data-coc-san-note>
        {t(`sanLoss.${note.scope}`, { loss: note.loss, threshold: note.threshold })}
        {withThreshold && <>{separator("dot")}{t(`singleLoss.${slug}`, { value: note.singleLoss })}</>}
      </span>
    </SanNoteMenu>
  );
}

function MythosHistory() {
  const t = useTranslations("cocPlay.vitals");
  const { slug, model, editable, setField } = useCocPlay();
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <Checkbox checked={model.mythosShocks >= 1} disabled={!editable} className="size-5"
        onCheckedChange={(checked) => setField(paths.mythosShocks, checked === true ? 1 : 0)} />
      {t(`mythosHistory.${slug}`)}
    </label>
  );
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

/** MOV, damage bonus, build and armor as chips. */
export function CombatStatChips({ className }: { className?: string }) {
  const t = useTranslations("cocPlay.combatStats");
  const vitals = useTranslations("cocPlay.vitals");
  const { values } = useCocPlay();
  const overrides = useSchemaStatic().formulaRuntime?.derivedOverrides;
  const armor = text((values.armor as { armorValue?: unknown } | undefined)?.armorValue) || "0";
  const chips = [
    ["mov", text(values.mov) || "—"], ["damageBonus", text(values.damageBonus) || "0"], ["build", text(values.build) || "0"], ["armor", armor],
  ] as const;
  return (
    <div className={cn("flex flex-wrap gap-2", className)} data-coc-combat-stats>
      {chips.map(([id, value]) => {
        // Mark derived values the player overrode. Armor is a field, not a derived value.
        const overridden = !!overrides && Object.hasOwn(overrides, id);
        return (
          <Fragment key={id}>
            <span className={cn("inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm", "tabular-nums", overridden ? "border-amber-500/60 bg-amber-500/10" : "border-border bg-muted/40")}
              title={overridden ? vitals("overridden") : undefined} data-coc-overridden={overridden || undefined}>
              {t(id, { value })}
              {overridden && <span className="text-xs text-amber-600 dark:text-amber-300" aria-label={vitals("overridden")}>*</span>}
            </span>
            {id === "mov" && <ChaseMovementChip />}
          </Fragment>
        );
      })}
    </div>
  );
}

/** Show the SAN lost since the last reset beside the vitals and statuses. */
export function VitalsBar({ wide }: { wide: boolean }) {
  const Tile = useCocInteraction().mode === "edit" ? EditVitalTile : PlayVitalTile;
  const layout = wide ? "wide" : "card";
  return <VitalsFrame marker="coc" layout={layout} tiles={VITALS.map((vital) => <Tile key={vital} vital={vital} layout={layout} />)}
    status={<><StatusRow /><SanLossNote withThreshold={wide} /><MythosHistory /></>} footer={<><CombatStatChips /><VitalsActions /></>} />;
}

export function CompactVitals() {
  const t = useTranslations("cocPlay.vitals");
  const { model } = useCocPlay();
  return <VitalsFrame marker="coc" layout="strip" items={VITALS.map((vital) => {
    const { current, max } = model.vitals[vital];
    return { id: vital, name: t(`short.${vital}`), current, max: vital === "luck" ? undefined : max };
  })} />;
}
