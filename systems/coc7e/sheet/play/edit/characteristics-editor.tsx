"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarClock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { NumberStepper } from "@skald/sheet-sdk/components/ui/number-stepper";
import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { recomputeDerivedSkillBases } from "../../../domain/derived-skill-bases";
import { numeric, objectValue } from "../../../domain/play/vitals";
import type { AgeAdjustmentConfig } from "../../../domain/types";
import { useCocPlay } from "../play-context";
import { EditorRow, EditorShell } from "./editor-shell";
import { useLiveRuleUpdate } from "./use-live-rule-update";

type Data = Record<string, unknown>;

export const CHARACTERISTICS = ["str", "con", "siz", "dex", "app", "int", "pow", "edu", "luck"] as const;
type Characteristic = (typeof CHARACTERISTICS)[number];

function read(data: Data, id: Characteristic): number {
  return numeric(objectValue(data[id])?.value) ?? numeric(data[id]) ?? 0;
}

/** The age range the age adjustment table covers; a System without the table has no adjustment. */
function ageAdjustable(data: Data, age: number, table: AgeAdjustmentConfig | undefined): boolean {
  if (!table?.brackets.length || data.pulpNoAgeModifiers === true) return false;
  return age >= 15 && age <= 89;
}

/** The characteristics and age written to the card: `<id>.value` and `age`, the rest of each kept. */
export function withCharacteristics(previous: Data, values: Partial<Record<Characteristic, number>>, age?: number): Data {
  const next: Data = { ...previous };
  for (const [id, value] of Object.entries(values) as [Characteristic, number][]) {
    next[id] = { ...objectValue(previous[id]), value };
  }
  if (age !== undefined) next.age = age;
  return next;
}

/**
 * The characteristics editor: STR to EDU, the starting Luck and age, then the age
 * adjustment, which is today's dialog (the family's `openAgeAdjustmentModal` handler, which
 * Pulp's no-age-modifiers rule hides).
 */
export function CharacteristicsEditor({ focus, onClose }: { focus?: string; onClose: () => void }) {
  const t = useTranslations("cocPlay.editor.characteristics");
  const editor = useTranslations("cocPlay.editor");
  const attr = useTranslations("attr");
  const { data, system } = useCocPlay();
  const { handlers, setData } = useSchemaStatic();
  const update = useLiveRuleUpdate();
  const [values, setValues] = useState(() => Object.fromEntries(CHARACTERISTICS.map((id) => [id, read(data, id)])) as Record<Characteristic, number>);
  const [age, setAge] = useState(() => numeric(data.age) ?? 25);
  const focusRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    focusRef.current?.querySelector<HTMLInputElement>(`input[data-characteristic='${focus}']`)?.focus();
  }, [focus]);

  const changed = () => {
    const out: Partial<Record<Characteristic, number>> = {};
    for (const id of CHARACTERISTICS) if (values[id] !== read(data, id)) out[id] = values[id];
    return out;
  };
  const save = () => {
    const nextAge = age !== numeric(data.age) ? age : undefined;
    const fields = changed();
    if (nextAge === undefined && Object.keys(fields).length === 0) return;
    update((previous) => recomputeDerivedSkillBases(withCharacteristics(previous, fields, nextAge), system));
  };
  const adjust = () => {
    const handler = handlers?.openAgeAdjustmentModal;
    save();
    onClose();
    if (handler && setData) void handler(withCharacteristics(data, changed(), age), (write) =>
      update((previous) => typeof write === "function" ? write(previous) : write));
  };
  const label = (id: Characteristic) => (id === "luck" ? t("luck") : `${attr(id.toUpperCase() as "STR")} ${id.toUpperCase()}`);

  return (
    <EditorShell name="characteristics" className="sm:max-w-2xl" title={t("title")} description={t(system.schema.fields?.damageBonus?.type === "computed" ? "description" : "descriptionBasic")} onClose={onClose} onSave={() => { save(); onClose(); }}>
      <div ref={focusRef} className="grid gap-1 sm:grid-cols-2 sm:gap-x-6">
        {CHARACTERISTICS.map((id) => (
          <EditorRow key={id} label={label(id)} hint={`${Math.floor(values[id] / 2)} | ${Math.floor(values[id] / 5)}`} htmlFor={`coc-char-${id}`}>
            <NumberStepper
              id={`coc-char-${id}`}
              data-characteristic={id}
              value={values[id]}
              min={0}
              max={id === "luck" ? 99 : undefined}
              onValueChange={(value) => setValues((previous) => ({ ...previous, [id]: value }))}
              decrementLabel={editor("decrease", { name: label(id) })}
              incrementLabel={editor("increase", { name: label(id) })}
              aria-label={label(id)}
            />
          </EditorRow>
        ))}
      </div>
      <div className="border-t border-border pt-2">
        <EditorRow label={t("age")} htmlFor="coc-char-age">
          <NumberStepper
            id="coc-char-age"
            value={age}
            min={15}
            max={120}
            onValueChange={setAge}
            decrementLabel={editor("decrease", { name: t("age") })}
            incrementLabel={editor("increase", { name: t("age") })}
            aria-label={t("age")}
          />
        </EditorRow>
        {handlers?.openAgeAdjustmentModal && ageAdjustable(data, age, system.gameData.ageBrackets as AgeAdjustmentConfig | undefined) && (
          <Button type="button" variant="outline" className="mt-2 min-h-11 w-full" onClick={adjust}>
            <CalendarClock className="size-4" aria-hidden="true" />
            {t("ageAdjustment")}
          </Button>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{t("recalcHint")}</p>
      </div>
    </EditorShell>
  );
}
