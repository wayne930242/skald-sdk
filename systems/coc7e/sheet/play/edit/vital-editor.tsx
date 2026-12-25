"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { NumberStepper } from "@skald/sheet-sdk/components/ui/number-stepper";
import { DerivedValue, useStagedOverrides } from "@skald/sheet-sdk/modules/character/ui/derived/derived-value";
import { numeric, objectValue } from "../../../domain/play/vitals";
import { useCocPlay } from "../play-context";
import { clampVital, vitalPath, vitalTop, type VitalId } from "../vitals-model";
import { EditorRow, EditorShell } from "./editor-shell";

const MAX_FORMULA: Partial<Record<VitalId, string>> = { hp: "hp_max", mp: "mp_max", san: "san_max" };

/**
 * HP, MP, SAN or Luck in edit mode: the current value, and the maximum as a derived
 * value the player may override (marked when set). Luck has no maximum but 99; its start is the
 * Luck characteristic, and SAN's is POW.
 */
export function VitalEditor({ vital, onClose }: { vital: VitalId; onClose: () => void }) {
  const t = useTranslations("cocPlay.vitals");
  const editor = useTranslations("cocPlay.editor");
  const { model, data, schema, setField } = useCocPlay();
  const { current, max } = model.vitals[vital];
  const [draft, setDraft] = useState(current);
  const name = t(vital);
  const formula = MAX_FORMULA[vital];
  const overrides = useStagedOverrides();
  const staged = formula ? overrides.changes[formula] : undefined;
  const draftMax = typeof staged?.value === "number" ? staged.value : max;
  const top = vitalTop(vital, draftMax);
  const start = vital === "san"
    ? numeric(objectValue(data.san)?.start) ?? numeric(objectValue(data.pow)?.value)
    : vital === "luck" ? numeric(objectValue(data.luck)?.value) : undefined;
  const save = () => {
    const next = clampVital(vital, draft, draftMax, current);
    if (next !== current) setField(vitalPath(schema.fields, vital), next);
    overrides.save();
    onClose();
  };
  return (
    <EditorShell name={`vital-${vital}`} title={editor("vital.title", { name })} onClose={onClose} onSave={save}>
      <EditorRow label={editor("vital.current")} htmlFor={`coc-vital-${vital}`}>
        <NumberStepper
          id={`coc-vital-${vital}`}
          value={draft}
          min={0}
          max={Number.isFinite(top) ? top : undefined}
          onValueChange={setDraft}
          decrementLabel={editor("decrease", { name })}
          incrementLabel={editor("increase", { name })}
          aria-label={editor("vital.currentOf", { name })}
        />
      </EditorRow>
      {formula ? (
        <DerivedValue fieldId={formula} label={editor("vital.max")} fallback={max} stage={overrides.stage} staged={staged} />
      ) : (
        <EditorRow label={editor("vital.max")}>
          <span className="text-lg font-semibold tabular-nums">99</span>
        </EditorRow>
      )}
      {start !== undefined && (
        <EditorRow label={vital === "san" ? editor("vital.startSan") : editor("vital.startLuck")}>
          <span className="text-lg font-semibold tabular-nums">{start}</span>
        </EditorRow>
      )}
      {vital === "hp" && (data.pulpSettings as { pulpHp?: boolean } | undefined)?.pulpHp === true && (
        <p className="text-xs text-muted-foreground">{editor("vital.pulpHp")}</p>
      )}
    </EditorShell>
  );
}
