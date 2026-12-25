"use client";

import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { Suspense, type ReactNode } from "react";
import { Briefcase, CalendarClock, ListChecks, ScrollText, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import type { FieldReference, SelectField } from "@skald/types/schema";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useSchemaStatic, type OptionSources } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { DerivedValue } from "@skald/sheet-sdk/modules/character/ui/derived/derived-value";
import {
  resolveSelectFieldOptions,
  selectFieldDisplayLabel,
} from "@skald/sheet-sdk/modules/character/ui/renderer/renderers/primitives/select-field";
import { getParsedOccupationForEra } from "../../../data-access/helpers";
import { LIFE_EVENT_ERAS } from "../../../domain/era-tables";
import { AttributesPanel } from "../attributes-panel";
import { useOpenCocEditor } from "../editor-host";
import { hostEditionParts } from "../host-edition";
import { useCocPlay } from "../play-context";
import { TemplateSection } from "../template-section";
import { LazyFieldRenderer } from "../template-renderers";
import { FellowsPickerButton } from "./fellows-picker";
import { GearLibraryButton } from "./gear-library";
import { CUSTOM_OCCUPATION, creditRating } from "./occupation-editor";

import "./investigator-panel.css";

const CARD = "min-w-0 space-y-2 rounded-2xl border border-border bg-card p-4";
// auto-fit leaves the single card full width when this edition or era omits its partner.
const CARD_ROW = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3";

const refs = new Map<string, FieldReference>();
function ref(fieldId: string): FieldReference {
  const found = refs.get(fieldId) ?? { type: "field-ref", fieldId, label: "" };
  refs.set(fieldId, found);
  return found;
}

/**
 * A field of today's template inside a play card (a list or a text field the view does not
 * restyle); `action` sits beside the title (a library or picker that adds to the field).
 */
export function FieldCard({ fieldId, title, name, action, inset = false }: { fieldId: string; title: string; name: string; action?: ReactNode; inset?: boolean }) {
  const { schema } = useCocPlay();
  if (!(fieldId in schema.fields)) return null;
  const Heading = inset ? "h4" : "h3";
  return (
    <section className={inset ? "min-w-0 space-y-2" : CARD} aria-label={title} data-coc-edit-card={name}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading className={inset ? "text-sm font-semibold text-muted-foreground" : "font-semibold"}>{title}</Heading>
        {action}
      </div>
      <Suspense fallback={<Skeleton className="h-10 rounded-lg bg-muted/40" aria-hidden="true" />}>
        <LazyFieldRenderer fieldRef={ref(fieldId)} />
      </Suspense>
    </section>
  );
}

function useOccupationLabel(): string {
  const { schema, data } = useCocPlay();
  const { optionSources } = useSchemaStatic();
  const { resolveI18n } = useSchemaI18n();
  const field = schema.fields.occupation;
  if (data.occupation === CUSTOM_OCCUPATION) return typeof data.customOccupationName === "string" ? data.customOccupationName.trim() : "";
  if (field?.type !== "select") return "";
  return selectFieldDisplayLabel(
    field as SelectField,
    typeof data.occupation === "string" ? data.occupation : undefined,
    data,
    resolveSelectFieldOptions(field as SelectField, optionSources as OptionSources | undefined),
    resolveI18n,
  );
}

/** The occupation, its credit rating range, and the doors to the occupation dialog and its skills. */
function OccupationCard() {
  const t = useTranslations("cocPlay.editor.occupation");
  const open = useOpenCocEditor();
  const { data, slug, model } = useCocPlay();
  const { handlers, setData } = useSchemaStatic();
  const label = useOccupationLabel();
  const name = typeof data.occupation === "string" ? data.occupation : "";
  const era = typeof data.era === "string" ? data.era : "1920s";
  const parsed = name && name !== CUSTOM_OCCUPATION ? getParsedOccupationForEra(name, era, slug) : null;
  const credit = creditRating(model.skillItems);
  return (
    <section className={CARD} aria-label={t("title")} data-coc-edit-card="occupation">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{t("title")}</h3>
          <p className="truncate text-lg">{label || t("unset")}</p>
          {parsed && (
            <p className="text-sm text-muted-foreground tabular-nums">
              {t("creditRange")} {t("range", { min: parsed.creditMin, max: parsed.creditMax })}
              {credit !== undefined && <> {t("creditNow", { value: credit })}</>}
            </p>
          )}
        </div>
        <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={() => open({ kind: "occupation" })}>
          <Briefcase className="size-4" aria-hidden="true" />
          {t("choose")}
        </Button>
      </div>
      {handlers?.openOccupationSkillsModal && setData && name && (
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => void handlers.openOccupationSkillsModal(data, setData)}>
          <ListChecks className="size-4" aria-hidden="true" />
          {t("skills")}
        </Button>
      )}
    </section>
  );
}

/** The life event (the template's 人生事件 dialog), in the eras that have one. */
function LifeEventCard() {
  const t = useTranslations("cocPlay.editor.lifeEvent");
  const { data } = useCocPlay();
  const { handlers, setData } = useSchemaStatic();
  if (!LIFE_EVENT_ERAS.has(String(data.era)) || !handlers?.openLifeEventModal || !setData) return null;
  const title = typeof data.lifeEventTitle === "string" ? data.lifeEventTitle.trim() : "";
  return (
    <section className={CARD} aria-label={t("title")} data-coc-edit-card="life-event">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{t("title")}</h3>
          <p className="truncate text-muted-foreground">{title || t("none")}</p>
        </div>
        <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={() => void handlers.openLifeEventModal(data, setData)}>
          <ScrollText className="size-4" aria-hidden="true" />
          {title ? t("change") : t("roll")}
        </Button>
      </div>
    </section>
  );
}

/** Sanity thresholds: derived, each with its override; classic has none. */
const THRESHOLDS = hostEditionParts?.sanityFields.editable ?? [];

function SanityThresholds() {
  const t = useTranslations("cocPlay.editor");
  const { schema, values } = useCocPlay();
  const { resolveI18n } = useSchemaI18n();
  const ids = THRESHOLDS.filter((id) => id in schema.fields);
  if (ids.length === 0) return null;
  return (
    <section className={CARD} aria-label={t("thresholds")} data-coc-edit-card="thresholds">
      <h3 className="font-semibold">{t("thresholds")}</h3>
      {ids.map((id) => {
        const fallback = values[id];
        return (
          <DerivedValue
            key={id}
            fieldId={id}
            label={resolveI18n(schema.fields[id].label ?? id)}
            fallback={typeof fallback === "number" ? fallback : undefined}
          />
        );
      })}
    </section>
  );
}

/**
 * 調查員 in edit mode: who the investigator is (today's identity fields), the
 * occupation, the life event of an era that has one, the characteristics (a tap edits them, with the age
 * adjustment), credit and assets, and gear.
 */
export function InvestigatorEditPanel({ compact }: { compact: boolean }) {
  const t = useTranslations("cocPlay.editor");
  const open = useOpenCocEditor();
  const { data } = useCocPlay();
  const investigator = useTranslations("cocPlay.investigator");
  const section = useTranslations("sheet.section");
  const age = typeof data.age === "number" ? data.age : undefined;
  const lifeEvents = LIFE_EVENT_ERAS.has(String(data.era));
  return (
    <div className="space-y-3" data-coc-investigator-tab="edit">
      {/* the portrait is edited from the sheet header */}
      <section className={CARD} aria-label={t("identity")}>
        <h3 className="font-semibold">{t("identity")}</h3>
        <TemplateSection id="basic-info-fields" />
      </section>
      <div className={CARD_ROW}>
        <OccupationCard />
        <LifeEventCard />
      </div>
      <div className={CARD_ROW}>
        <section className={CARD} aria-label={t("characteristics.title")} data-coc-edit-card="characteristics">
          {compact ? <AttributesPanel /> : <h3 className="font-semibold">{t("characteristics.title")}</h3>}
          <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => open({ kind: "characteristics" })}>
            <CalendarClock className="size-4" aria-hidden="true" />
            {age === undefined ? t("characteristics.open") : t("characteristics.openWithAge", { age })}
          </Button>
        </section>
        <SanityThresholds />
      </div>
      <section className={CARD} aria-label={investigator("credit")} data-coc-edit-card="finances">
        <h3 className="font-semibold">{investigator("credit")}</h3>
        <div className="@container">
          <div className="grid gap-4 @xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] [&>:only-child]:col-span-full">
            <FieldCard inset fieldId="assetsInfo" title={section("credit")} name="credit" />
            {!lifeEvents && <FieldCard inset fieldId="assetsList" title={section("assets")} name="assets" />}
          </div>
        </div>
      </section>
      <div className={CARD_ROW}>
        <FieldCard fieldId="gear" title={t("gear")} name="gear" action={<GearLibraryButton />} />
        {lifeEvents && <FieldCard fieldId="armor" title={section("armor")} name="armor" />}
      </div>
    </div>
  );
}

/**
 * 背景 in edit mode adds the fellow investigators (typed, or picked from the card's tables) and,
 * when the card uses talents, 選擇異才.
 */
export function BackstoryEditExtras() {
  const t = useTranslations("cocPlay.editor");
  const { data } = useCocPlay();
  const { handlers, setData } = useSchemaStatic();
  const talents = (data.pulpSettings as { useTalents?: boolean } | undefined)?.useTalents === true;
  return (
    <>
      {talents && handlers?.openTalentsModal && setData && (
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => void handlers.openTalentsModal(data, setData)} data-coc-talents-edit>
          <Sparkles className="size-4" aria-hidden="true" />
          {t("talents")}
        </Button>
      )}
      <FieldCard fieldId="fellowInvestigators" title={t("fellows")} name="fellows" action={<FellowsPickerButton />} />
    </>
  );
}
