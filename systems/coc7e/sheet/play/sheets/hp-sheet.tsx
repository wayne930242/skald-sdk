"use client";

import { Suspense, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Checkbox } from "@skald/sheet-sdk/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { IntegerTextInput } from "@skald/sheet-sdk/components/ui/integer-text-input";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { SEGMENT_ITEM_CLASS } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-options-dialog";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { buildFormulaContext } from "../../../domain/coc-default-skills";
import {
  healingKindFor,
  planDamage,
  planHealing,
  planMajorWoundConResult,
  type HpState,
  type HpWrites,
} from "../../../domain/play/damage";
import { parseBoundedDice } from "@skald/dice";
import { COC_PLAY_PATHS as paths } from "../../../domain/play/paths";
import { readPath } from "../../../domain/play/vitals";
import { useCocPlay } from "../play-context";
import { SheetsCatalog } from "./sheets-catalog";
import { rollCheck, rollTotal, SHEET_CONTENT_CLASS } from "./sheet-rolls";
import { toastWithUndo, useSheetNote, useSheetWrites } from "./sheet-writes";

type Mode = "damage" | "heal";
const FLAGS = ["majorWound", "unconscious", "dying"] as const;

/**
 * The HP sheet, from a tap on the HP value in play: take damage or heal, typed or rolled
 * (a dice roll goes through the sheet's roll path, so the table sees it). Applying writes HP and the
 * wound flags the rules give (`planDamage`, `planHealing`) at once and closes; the toast undoes it,
 * and in a table a chat line records it. A major wound may roll CON right after; dying
 * shows the play view's dying notice.
 */
export default function HpSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const writes = useSheetWrites();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <Suspense fallback={null}>
          <SheetsCatalog>
            <Content writes={writes} onClose={() => onOpenChange(false)} />
          </SheetsCatalog>
        </Suspense>
      )}
    </Dialog>
  );
}

function hpStateOf(model: ReturnType<typeof useCocPlay>["model"], data: Record<string, unknown>): HpState {
  const { current, max } = model.vitals.hp;
  return { current, max, majorWound: data.majorWound === true, unconscious: data.unconscious === true, dying: data.dying === true };
}

function Content({ writes, onClose }: { writes: ReturnType<typeof useSheetWrites>; onClose: () => void }) {
  const t = useTranslations("cocSheets.hp");
  const sheets = useTranslations("cocSheets");
  const { model, data } = useCocPlay();
  const rollContext = useRollOptional();
  const note = useSheetNote();
  const hp = hpStateOf(model, data);
  const stabilized = readPath(data, paths.stabilized) === true;
  const con = buildFormulaContext(data).con ?? 0;

  const [mode, setMode] = useState<Mode>("damage");
  const [text, setText] = useState("");
  const [markMajor, setMarkMajor] = useState(true);
  const [rollCon, setRollCon] = useState(true);
  const [rolling, setRolling] = useState(false);
  const applied = useRef(false);
  /** The damage was rolled here, not typed (− / + may adjust it): the CON check then follows from that roll. */
  const rolledDamage = useRef(false);

  const trimmed = text.trim();
  const typed = /^\d+$/.test(trimmed) ? Number(trimmed) : null;
  const dice = typed === null && trimmed ? parseBoundedDice(trimmed) : null;
  const rollable = !!dice && dice.dice.length > 0 && dice.min >= 0;
  const invalid = trimmed !== "" && typed === null && !rollable;
  const amount = typed ?? 0;
  const healKind = healingKindFor(hp, stabilized);

  const damage = planDamage(hp, amount, { markMajorWound: markMajor || hp.majorWound });
  const heal = healKind ? planHealing(hp, amount, healKind) : null;
  const after = mode === "damage" ? hp.current - damage.amount : hp.current + (heal?.amount ?? 0);
  const majorHit = mode === "damage" && amount > 0 && amount >= damage.majorWoundThreshold;
  // A hit that already knocks out (HP 0), or one on an unconscious investigator, needs no CON
  const conMoot = hp.unconscious ? "unconscious" : damage.writes.unconscious === true ? "zero" : null;
  const canApply = writes.editable && amount > 0 && (mode === "damage" ? damage.amount > 0 || Object.keys(damage.writes).length > 0 : (heal?.amount ?? 0) > 0);

  const step = (delta: number) => setText(String(Math.max(0, (typed ?? 0) + delta)));

  const rollAmount = async () => {
    if (!rollContext || !rollable || rolling) return;
    setRolling(true);
    try {
      const total = await rollTotal(rollContext, trimmed, t(mode === "damage" ? "rollDamage" : "rollHeal", { dice: trimmed.toUpperCase() }), `hp:${mode}`);
      if (total !== null) {
        setText(String(Math.max(0, total)));
        rolledDamage.current = mode === "damage";
      }
    } finally {
      setRolling(false);
    }
  };

  const flagNames = (flags: HpWrites) => FLAGS.filter((flag) => flags[flag] === true).map((flag) => t(`status.${flag}`)).join(t("separator"));

  const apply = () => {
    if (!canApply || applied.current) return;
    applied.current = true;
    const before = hp.current;
    const plan: HpWrites & { [paths.stabilized]?: boolean } = mode === "damage" ? { ...damage.writes } : { ...(heal?.writes ?? {}) };
    // A new dying state, or one Medicine ended, is no longer stabilized
    if (stabilized && (plan.dying === true || plan.dying === false)) plan[paths.stabilized] = false;
    const changes = writes.apply(plan);
    // An undo cancels the CON follow-up still rolling
    let undone = false;
    onClose();
    if (changes.length === 0) return;
    const value = mode === "damage" ? before - damage.amount : before + (heal?.amount ?? 0);
    const flags = flagNames(plan);
    const summary = t(mode === "damage" ? "toast.damage" : "toast.heal", { before, after: value });
    toastWithUndo(flags ? `${summary}${t("separator")}${flags}` : summary, sheets("undo"), () => {
      undone = true;
      writes.undo(changes);
      void note(t("chat.undo", { before: value, after: before }), before);
    });
    const label = t(mode === "damage" ? "chat.damage" : "chat.heal", { amount, before, after: value });
    void note(flags ? `${label}${t("separator")}${flags}` : label, value);
    // 套用後擲 CON: a failed CON knocks the investigator out (same undo as the damage)
    if (mode === "damage" && rollContext && rollCon && !conMoot && damage.prompts.some((prompt) => prompt.kind === "major-wound-con")) {
      void rollCheck(rollContext, con, t("conLabel"), "con", rolledDamage.current ? "hp:damage" : undefined).then((passed) => {
        if (passed !== false || undone) return;
        changes.push(...writes.apply(planMajorWoundConResult(false)));
        void note(t("chat.unconscious"), value);
      });
    }
  };

  return (
    <DialogContent size="md" phone="full" className={SHEET_CONTENT_CLASS} data-coc-hp-sheet>
      <DialogHeader className="text-left">
        <DialogTitle className="flex items-baseline gap-3 text-xl">
          <span>{t("title")}</span>
          <span className="font-normal tabular-nums text-muted-foreground">{t("current", { current: hp.current, max: hp.max })}</span>
        </DialogTitle>
        <DialogDescription className="sr-only">{t("description")}</DialogDescription>
      </DialogHeader>
      <ToggleGroup
        type="single"
        value={mode}
        onValueChange={(next) => {
          if (next === "damage" || next === "heal") setMode(next);
        }}
        aria-label={t("mode.label")}
        className="w-full gap-0 rounded-full border bg-muted p-1"
      >
        <ToggleGroupItem value="damage" className={SEGMENT_ITEM_CLASS}>{t("mode.damage")}</ToggleGroupItem>
        <ToggleGroupItem value="heal" className={SEGMENT_ITEM_CLASS}>{t("mode.heal")}</ToggleGroupItem>
      </ToggleGroup>

      <div className="space-y-2">
        <div className="flex items-center justify-center gap-4">
          <Button type="button" variant="outline" size="icon" className="size-11 rounded-full" aria-label={t("decrease")} disabled={(typed ?? 0) <= 0} onClick={() => step(-1)}>
            <Minus />
          </Button>
          <IntegerTextInput
            min={0}
            value={text}
            onValueChange={(next) => {
              setText(next);
              rolledDamage.current = false;
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) apply();
            }}
            placeholder="0"
            aria-label={t(mode === "damage" ? "amount.damage" : "amount.heal")}
            aria-invalid={invalid}
            className="h-16 w-36 rounded-xl border-2 border-accent/70 text-center text-3xl font-semibold tabular-nums"
            data-coc-hp-amount
          />
          <Button type="button" variant="outline" size="icon" className="size-11 rounded-full" aria-label={t("increase")} onClick={() => step(1)}>
            <Plus />
          </Button>
        </div>
        {rollable ? (
          <div className="flex justify-center">
            <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={!rollContext || rolling} onClick={() => void rollAmount()} data-coc-hp-roll>
              {t("roll", { dice: trimmed.toUpperCase() })}
            </Button>
          </div>
        ) : (
          <p className={cn("text-center text-xs", invalid ? "text-destructive" : "text-muted-foreground")}>{t(invalid ? "invalid" : "diceHint")}</p>
        )}
        <p className="text-center text-xl font-semibold tabular-nums" data-coc-hp-preview>
          {t("preview", { before: hp.current, after })}
        </p>
      </div>

      {majorHit && (
        <div className="space-y-2 rounded-lg border border-amber-500/60 bg-amber-500/10 p-3" data-coc-hp-major>
          <p className="font-semibold text-amber-800 dark:text-amber-300">
            {t("major.title", { amount, threshold: damage.majorWoundThreshold })}
          </p>
          <p className="text-sm">{t("major.body")}</p>
          {/* One hit of max HP or more kills. A warning only, no dead state */}
          {amount >= hp.max && <p className="text-sm font-semibold text-destructive" data-coc-hp-death>{t("major.death")}</p>}
          {hp.majorWound ? (
            <p className="text-sm text-muted-foreground">{t("major.already")}</p>
          ) : (
            <label className="flex min-h-11 items-center gap-3">
              <Checkbox checked={markMajor} onCheckedChange={(checked) => setMarkMajor(checked === true)} className="size-5" />
              <span>{t("major.mark")}</span>
            </label>
          )}
          {rollContext && (markMajor || hp.majorWound) && conMoot && (
            <p className="text-sm text-muted-foreground" data-coc-hp-con-moot>{t(`major.conMoot.${conMoot}`)}</p>
          )}
          {rollContext && (markMajor || hp.majorWound) && !conMoot && (
            <label className="flex min-h-11 items-center gap-3">
              <Checkbox checked={rollCon} onCheckedChange={(checked) => setRollCon(checked === true)} className="size-5" />
              <span className="tabular-nums">{t("major.con", { value: con })}</span>
            </label>
          )}
        </div>
      )}

      <div className="space-y-0.5 text-xs text-muted-foreground">
        {mode === "damage" ? (
          <>
            <p>{t("notes.zero")}</p>
            <p>{t("notes.armor")}</p>
          </>
        ) : (
          <p data-coc-hp-heal-note>{t(`notes.heal.${healKind ?? "dying"}`)}</p>
        )}
        {!writes.editable && <p>{t("notes.readOnly")}</p>}
      </div>

      <Button type="button" data-mini-clear="" className="min-h-12 w-full rounded-full text-base" disabled={!canApply} onClick={apply} data-coc-hp-apply>
        {mode === "damage"
          ? t("apply.damage", { amount: damage.amount })
          : t("apply.heal", { amount: heal?.amount ?? 0 })}
      </Button>
    </DialogContent>
  );
}
