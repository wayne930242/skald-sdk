// `action-button`: a button that changes fields of the sheet without a roll (Rest). It says what it
// changed and offers the way back, since one press can overwrite several values.
"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { ActionButtonField } from "@skald/types/schema";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import type { ChangedField } from "@skald/sheet-sdk/modules/character/domain/sheets/field-changes";
import { useFieldChanges } from "../../field-changes";
import { FieldIcon } from "../../primitives/field-icon";
import { registerFieldRenderer, type FieldRendererProps } from "../../registry";

export function ActionButtonFieldRenderer({ field }: FieldRendererProps<ActionButtonField>) {
  const change = useFieldChanges();
  const { resolveI18n } = useSchemaI18n();
  const t = useTranslations("renderer.changes");
  const label = resolveI18n(field.label) || field.id;

  const shown = ({ field: changed }: ChangedField, value: ChangedField["after"]): string => {
    if (typeof value === "boolean") return t(value ? "on" : "off");
    if (value === "") return t("empty");
    const option = changed.type === "select" && Array.isArray(changed.options)
      ? changed.options.find((candidate) => candidate.value === value)
      : undefined;
    return option ? resolveI18n(option.label) : String(value);
  };

  const press = () => {
    const applied = change?.(field.changes);
    if (!applied) return;
    if (applied.changed.length === 0) {
      toast(t("unchanged", { action: label }));
      return;
    }
    toast(label, {
      description: (
        <ul>
          {applied.changed.map((entry) => (
            <li key={entry.path}>
              {t("changed", {
                field: resolveI18n(entry.field.label) || entry.field.id,
                before: shown(entry, entry.before),
                after: shown(entry, entry.after),
              })}
            </li>
          ))}
        </ul>
      ),
      action: {
        label: t("undo"),
        onClick: () => {
          if (!applied.undo()) toast(t("changedSince"));
        },
      },
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      onClick={press}
      disabled={!change}
      title={resolveI18n(field.tooltip) || undefined}
      className="min-h-11 whitespace-normal sm:min-h-9 print:hidden"
    >
      <FieldIcon name={field.icon} fallback={RotateCcw} className="h-4 w-4" />
      {label}
    </Button>
  );
}

registerFieldRenderer("action-button", ActionButtonFieldRenderer);
