"use client";

import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { useTranslations } from "next-intl";
import type { SelectField } from "@skald/types/schema";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useSchemaStatic, type OptionSources } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import {
  resolveSelectFieldOptions,
  selectFieldDisplayLabel,
} from "@skald/sheet-sdk/modules/character/ui/renderer/renderers/primitives/select-field";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";
import { AttributesPanel } from "./attributes-panel";
import { EditPanels } from "./editor-host";
import { hostEditionParts } from "./host-edition";
import { useCocInteraction } from "./interaction";
import { useCocPlay } from "./play-context";
import { TemplateSection } from "./template-section";

const CARD = "rounded-2xl border border-border bg-card p-4";

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

/** More about who the investigator is, shown when filled and only for the fields the schema carries */
const IDENTITY_EXTRAS: NonNullable<typeof hostEditionParts>["identityFields"] = [{ id: "archetypeLabel" }, ...(hostEditionParts?.identityFields ?? [])];

function Summary() {
  const t = useTranslations("cocPlay.investigator");
  const separator = useTranslations("cocPlay.separator");
  const { schema, data, system } = useCocPlay();
  const { optionSources } = useSchemaStatic();
  const { resolveI18n } = useSchemaI18n();
  const field = schema.fields.occupation;
  const occupation = field?.type === "select"
    ? selectFieldDisplayLabel(
      field as SelectField,
      typeof data.occupation === "string" ? data.occupation : undefined,
      data,
      resolveSelectFieldOptions(field as SelectField, optionSources as OptionSources | undefined),
      resolveI18n,
    )
    : text(data.customOccupationName);
  const age = text(data.age);
  const headline = [occupation, age && t("age", { age }), text(data.eraLabel)].filter(Boolean);
  const places = [
    text(data.birthplace) && t("birthplace", { place: text(data.birthplace) }),
    text(data.residence) && t("residence", { place: text(data.residence) }),
  ].filter(Boolean);
  const player = text(data.player);
  const extras = IDENTITY_EXTRAS.filter(({ id }) => id in schema.fields).map(({ id, text: named }) => {
    const value = text(data[id]);
    return {
      id,
      label: resolveI18n(schema.fields[id].label ?? id),
      value: value && named ? named(value, system.gameData, resolveI18n) : value,
    };
  }).filter((row) => row.value !== "");
  if (headline.length === 0 && places.length === 0 && !player && extras.length === 0) return null;
  return (
    <section className={CARD} data-coc-identity>
      {headline.length > 0 && <p className="text-lg font-semibold">{headline.join(separator("dot"))}</p>}
      {extras.length > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1">
          {extras.map((row) => (
            <div key={row.id} className="flex items-baseline gap-1.5" data-coc-identity-field={row.id}>
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-medium">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {places.length > 0 && <p className="text-muted-foreground">{places.join(separator("dot"))}</p>}
      {player && <p className="text-muted-foreground">{t("player", { name: player })}</p>}
    </section>
  );
}

/** Derived values worth a glance: what the schema computes. */
const DERIVED: readonly string[] = ["mov", "damageBonus", "build", ...(hostEditionParts?.sanityFields.shown ?? [])];

function Derived() {
  const t = useTranslations("cocPlay.investigator");
  const vitals = useTranslations("cocPlay.vitals");
  const { schema, values, data } = useCocPlay();
  const overrides = useSchemaStatic().formulaRuntime?.derivedOverrides;
  const { resolveI18n } = useSchemaI18n();
  const start = text((data.san as { start?: unknown } | undefined)?.start) || text((data.pow as { value?: unknown } | undefined)?.value);
  const rows = [
    ...DERIVED.filter((id) => id in schema.fields).map((id) => ({
      id,
      label: resolveI18n(schema.fields[id].label ?? id),
      value: text(values[id]) || "—",
    })),
    { id: "startSan", label: t("startSan"), value: start || "—" },
  ];
  return (
    <section className={CARD} aria-label={t("derived")} data-coc-derived>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.id} className="flex items-baseline justify-between gap-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {row.value}
              {/* A value the player overrode is marked */}
              {overrides && Object.hasOwn(overrides, row.id) && (
                <span className="ml-0.5 text-xs text-amber-600 dark:text-amber-300" title={vitals("overridden")} aria-label={vitals("overridden")} data-coc-overridden>*</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * 調查員: who the investigator is, the characteristics on a phone (the desktop shows
 * them beside the tabs), derived values, and today's credit, gear and assets fields. Edit mode
 * is the edit panel: identity, occupation, life event, characteristics, credit, gear.
 */
export function InvestigatorTab({ compact }: { compact: boolean }) {
  const editing = useCocInteraction().mode === "edit";
  if (editing) {
    return (
      <PlayLoadBoundary marker="coc" fallback={<Skeleton className="h-40 rounded-xl bg-muted/40" aria-hidden="true" />}>
        <EditPanels.Investigator compact={compact} />
      </PlayLoadBoundary>
    );
  }
  return (
    <div className="space-y-3" data-coc-investigator-tab="play">
      <Summary />
      {compact && <AttributesPanel />}
      <Derived />
      <TemplateSection id="credit-gear-assets" />
    </div>
  );
}
