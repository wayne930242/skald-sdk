"use client";

import { useEffect, useState, type ComponentType } from "react";
import { sheetOptionRef, type SheetOptionEditorProps, type SheetOptionPreset, type SheetOptionRecordField, type SheetOptionSlot, type SheetOptionsPluginLoader } from "@skald/sheet-sdk/modules/systems";
import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@skald/sheet-sdk/components/ui/select";
import { useTranslations } from "next-intl";
import { isRecord } from "../domain/values";
import { ListEditor, TableEditor } from "./collection-editors";
import { ChoiceEditor, CONTROL, CurrencyEditor, NumberEditor, TextEditor, ToggleEditor } from "./scalar-editors";

interface EditorProps {
  /** The control's id; nested controls derive theirs from it. */
  readonly id: string;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly disabled?: boolean;
}

/** One kind's editor, for a slot or a record's field. */
function KindEditor({ id, item, value, onChange, disabled }: EditorProps & { item: SheetOptionSlot | SheetOptionRecordField }) {
  const common = { id, label: item.label, value, onChange, disabled };
  switch (item.kind) {
    case "choice":
      return <ChoiceEditor {...common} shape={item.shape} />;
    case "number":
      return <NumberEditor {...common} shape={item.shape} />;
    case "toggle":
      return <ToggleEditor {...common} />;
    case "text":
      return <TextEditor {...common} shape={item.shape} />;
    case "list":
      return <ListEditor {...common} shape={item.shape} />;
    case "table":
      return <TableEditor {...common} shape={item.shape} />;
    case "currency":
      return <CurrencyEditor {...common} />;
    case "record":
      return <RecordEditor {...common} fields={item.shape.fields} />;
  }
}

/** A record's fields, each with its own label and editor; a change replaces one field. */
function RecordEditor({ id, fields, value, onChange, disabled }: EditorProps & { fields: readonly SheetOptionRecordField[] }) {
  const current = isRecord(value) ? value : {};
  return (
    <div className="grid gap-4">
      {fields.map((field) => {
        const fieldId = `${id}-${field.id}`;
        const labelled = field.kind === "number" || field.kind === "text";
        return (
          <div key={field.id} role="group" aria-labelledby={`${fieldId}-label`} className="grid gap-1.5">
            {labelled ? (
              <label id={`${fieldId}-label`} htmlFor={fieldId} className="text-sm font-medium">{field.label}</label>
            ) : (
              <span id={`${fieldId}-label`} className="text-sm font-medium">{field.label}</span>
            )}
            {field.hint ? <p className="text-xs text-muted-foreground">{field.hint}</p> : null}
            <KindEditor id={fieldId} item={field} value={current[field.id]} disabled={disabled} onChange={(next) => onChange({ ...current, [field.id]: next })} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * The editor of one option slot (ADR 0031): a form for its kind, usable on a phone (every target
 * 44 px), or the System's own form when the slot names one (`editor`) and the caller hands over
 * the plugins' loader. It edits the value only; the caller owns the policy and where the value goes.
 */
export function SheetOptionEditor({ id, slot, value, onChange, disabled, loadPlugin }: EditorProps & {
  slot: SheetOptionSlot;
  /** The plugins' sheet options code, for a slot's System editor; without it the generic form is used. */
  loadPlugin?: SheetOptionsPluginLoader;
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      {slot.editor && loadPlugin ? (
        <SystemEditor editor={slot.editor} loadPlugin={loadPlugin} id={id} slot={slot} value={value} onChange={onChange} disabled={disabled} />
      ) : (
        <KindEditor id={id} item={slot} value={value} onChange={onChange} disabled={disabled} />
      )}
    </fieldset>
  );
}

type Loaded = { readonly ref: string; readonly Editor: ComponentType<SheetOptionEditorProps> | null };

/** A System's form for a slot (`<namespace>/<name>`), loaded on demand. */
function SystemEditor({ editor, loadPlugin, ...props }: SheetOptionEditorProps & { editor: string; loadPlugin: SheetOptionsPluginLoader }) {
  const t = useTranslations("sheetOptions");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let live = true;
    const parts = sheetOptionRef(editor);
    const load = async () => {
      const entry = parts ? (await loadPlugin(parts.namespace))?.editors?.[parts.name] : undefined;
      return entry ? entry() : null;
    };
    load().then(
      (Editor) => { if (live) setLoaded({ ref: editor, Editor }); },
      () => { if (live) setLoaded({ ref: editor, Editor: null }); },
    );
    return () => { live = false; };
  }, [editor, loadPlugin]);
  if (loaded?.ref !== editor) return <InlinePending showLabel className="text-sm text-muted-foreground" label={t("editorLoading")} />;
  const { Editor } = loaded;
  if (!Editor) return <p role="alert" className="text-sm text-destructive">{t("editorFailed")}</p>;
  return <Editor {...props} />;
}

/** Starts the value over from a System catalog's preset (a credit preset); the GM edits on from there. */
export function SheetOptionPresetPicker({ id, presets, onPick, disabled }: {
  id: string;
  presets: readonly SheetOptionPreset[];
  onPick: (preset: SheetOptionPreset) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("sheetOptions.presets");
  if (presets.length === 0) return null;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">{t("label")}</label>
      {/* Always shows the placeholder: a preset is a starting point, not a value kept. */}
      <Select
        value=""
        disabled={disabled}
        onValueChange={(picked) => {
          const preset = presets.find((candidate) => candidate.id === picked);
          if (preset) onPick(preset);
        }}
      >
        <SelectTrigger id={id} className={`${CONTROL} max-w-sm`}>
          <SelectValue placeholder={t("placeholder")} />
        </SelectTrigger>
        <SelectContent>
          {presets.map((preset) => (
            <SelectItem key={preset.id} value={preset.id} className="min-h-11">{preset.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
