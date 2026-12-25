"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTranslations } from "next-intl";
import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";
import type { SheetOptionChoice, SheetOptionEditorProps } from "@skald/sheet-sdk/modules/systems";
import { FATE_CUSTOM_OPTION, fateCustomDefinition, readFateAxisValue, type FateAxisValues } from "../../domain/custom";
import { loadFatePresetCatalog, loadFatePresetLabels, type FatePresetAxis, type FatePresetCatalog, type FatePresetLabels } from "../../domain/presets";
import { fateCustomStart, withSystemSkillNames } from "../start";
import { ChoiceField } from "./fields";
import { FATE_AXIS_FORMS } from "./forms";

/**
 * A key no field of the axis's slot has: an unfinished custom value carries it, so the value does
 * not fit its slot and the setup cannot save it, as an unfinished table cell does (ADR 0031).
 */
const UNFINISHED = "unfinished";

interface Resources {
  readonly catalog: FatePresetCatalog;
  readonly labels: FatePresetLabels;
  readonly messages: Record<string, unknown>;
}

const loaded = new Map<string, Promise<Resources>>();

function loadResources(locale: "en" | "zh-TW"): Promise<Resources> {
  let found = loaded.get(locale);
  if (!found) {
    const pending = Promise.all([
      loadFatePresetCatalog(),
      loadFatePresetLabels(locale),
      locale === "zh-TW"
        ? import("@skald/system-fate/data/fate-condensed/messages/v2-options/zh-TW.json").then((module) => module.default)
        : import("@skald/system-fate/data/fate-condensed/messages/v2-options/en.json").then((module) => module.default),
      locale === "zh-TW"
        ? import("@skald/system-fate/data/fate-condensed/messages/zh-TW.json").then((module) => module.default.skill)
        : import("@skald/system-fate/data/fate-condensed/messages/en.json").then((module) => module.default.skill),
    ]).then(([catalog, labels, messages, skills]) => ({ catalog, labels: withSystemSkillNames(labels, skills), messages }));
    found = pending;
    loaded.set(locale, pending);
    pending.catch(() => {
      if (loaded.get(locale) === pending) loaded.delete(locale);
    });
  }
  return found;
}

/** A value as the slot keeps it: the draft when it reads, else the draft marked unfinished. */
function slotValue<A extends FatePresetAxis>(axis: A, draft: FateAxisValues[A]): unknown {
  const read = readFateAxisValue(axis, draft);
  return read && (read.option !== FATE_CUSTOM_OPTION || fateCustomDefinition(axis, read)) ? read : { ...draft, [UNFINISHED]: null };
}

/** The form's draft from a value: the slot's own fields, without the unfinished mark. */
function draftOf<A extends FatePresetAxis>(value: unknown, fallback: string): FateAxisValues[A] {
  if (typeof value !== "object" || value === null || typeof (value as { option?: unknown }).option !== "string") {
    return { option: fallback } as FateAxisValues[A];
  }
  const copy = { ...(value as Record<string, unknown>) };
  delete copy[UNFINISHED];
  return copy as unknown as FateAxisValues[A];
}

/**
 * One axis of Fate's recipe as a table setup's option (ADR 0031, W3): a catalog pick, or 「自訂」
 * with the axis's own form, starting from the option picked before. An unfinished form keeps
 * what the GM typed and passes the value on marked unfinished, so the setup asks for it to be
 * finished before it saves.
 */
function FateAxisEditor<A extends FatePresetAxis>({ axis, id, slot, value, onChange, disabled }: SheetOptionEditorProps & { axis: A }) {
  const locale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const outer = useMessages();
  const common = useTranslations("common");
  const [resources, setResources] = useState<{ locale: string; content: Resources | null } | null>(null);
  useEffect(() => {
    let live = true;
    loadResources(locale).then(
      (content) => { if (live) setResources({ locale, content }); },
      () => { if (live) setResources({ locale, content: null }); },
    );
    return () => { live = false; };
  }, [locale]);
  const content = resources?.locale === locale ? resources.content : undefined;
  const messages = useMemo(() => ({ ...outer, ...content?.messages }), [outer, content]);
  if (content === undefined) return <InlinePending showLabel className="text-sm text-muted-foreground" label={common("loading")} />;
  if (content === null) return <p className="text-sm text-destructive" role="alert">{common("error")}</p>;
  const choices = slot.kind === "record" && slot.shape.fields[0]?.kind === "choice" ? slot.shape.fields[0].shape.options : [];
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AxisForm axis={axis} id={id} choices={choices} value={value} onChange={onChange} disabled={disabled} catalog={content.catalog} labels={content.labels} />
    </NextIntlClientProvider>
  );
}

function AxisForm<A extends FatePresetAxis>({ axis, id, choices, value, onChange, disabled, catalog, labels }: {
  axis: A;
  id: string;
  choices: readonly SheetOptionChoice[];
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  catalog: FatePresetCatalog;
  labels: FatePresetLabels;
}) {
  const t = useTranslations("fateOptionsEditor");
  const fallback = choices[0]?.value ?? FATE_CUSTOM_OPTION;
  const [draft, setDraft] = useState<FateAxisValues[A]>(() => draftOf<A>(value, fallback));
  const [source, setSource] = useState(value);
  if (source !== value) {
    setSource(value);
    // A value from outside (a shortcut, 還原) replaces the draft; the GM's own unfinished one stays.
    if (JSON.stringify(slotValue(axis, draft)) !== JSON.stringify(value)) setDraft(draftOf<A>(value, fallback));
  }
  const edit = (next: FateAxisValues[A]) => {
    setDraft(next);
    onChange(slotValue(axis, next));
  };
  const Form = FATE_AXIS_FORMS[axis] as ComponentType<{ id: string; value: FateAxisValues[A]; onChange: (value: FateAxisValues[A]) => void; labels: FatePresetLabels; disabled?: boolean }>;
  const custom = draft.option === FATE_CUSTOM_OPTION;
  const unfinished = custom && !fateCustomDefinition(axis, draft);
  return (
    <div className="grid gap-3" data-fate-option-axis={axis}>
      <ChoiceField
        id={`${id}-option`}
        label={t("rule")}
        value={draft.option}
        options={choices}
        disabled={disabled}
        onChange={(option) => {
          if (option === draft.option) return;
          // 自訂 starts from the rule picked before, so the GM changes only what differs.
          edit(option === FATE_CUSTOM_OPTION ? fateCustomStart(axis, draft.option, catalog, labels) : ({ option } as FateAxisValues[A]));
        }}
      />
      {custom ? <Form id={id} value={draft} onChange={edit} labels={labels} disabled={disabled} /> : null}
      {unfinished ? <p role="status" className="text-sm text-destructive">{t("unfinished")}</p> : null}
    </div>
  );
}

const editors = new Map<FatePresetAxis, ComponentType<SheetOptionEditorProps>>();

/** The form of one axis, the same component on every call so it keeps its state across renders. */
export function fateAxisEditor(axis: FatePresetAxis): ComponentType<SheetOptionEditorProps> {
  let found = editors.get(axis);
  if (!found) {
    const Bound = (props: SheetOptionEditorProps) => <FateAxisEditor {...props} axis={axis} />;
    Bound.displayName = `FateAxisEditor(${axis})`;
    found = Bound;
    editors.set(axis, found);
  }
  return found;
}
