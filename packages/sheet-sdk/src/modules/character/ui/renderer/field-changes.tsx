"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { CharacterData } from "@skald/dice";
import type { FieldChange } from "@skald/types/schema";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import {
  applyFieldChanges,
  changedKeys,
  undoFieldChanges,
  type ChangedField,
  type FieldChangesOutcome,
} from "@skald/sheet-sdk/modules/character/domain/sheets/field-changes";
import type { SchemaStaticContextValue } from "./schema-context";

interface SheetScope {
  sheet: SchemaStaticContextValue;
  rendered: RefObject<CharacterData>;
}

const SheetChangesContext = createContext<SheetScope | null>(null);

/**
 * The whole sheet's schema and writers, which a list row's own contexts hide: `changes` always name
 * the character's fields. Outside it (a wizard step) nothing is changed.
 */
export function SheetChangesProvider({ sheet, data, children }: { sheet: SchemaStaticContextValue; data: CharacterData; children: ReactNode }) {
  const rendered = useRef(data);
  useEffect(() => {
    rendered.current = data;
  });
  const scope = useMemo(() => ({ sheet, rendered }), [sheet]);
  return <SheetChangesContext.Provider value={scope}>{children}</SheetChangesContext.Provider>;
}

/** Changes a sheet made, and the way back. */
export interface AppliedChanges {
  changed: ChangedField[];
  /** False when a value was written since: that one stays. */
  undo: () => boolean;
}

/**
 * Makes a template's `changes` on the character's latest data; null where the viewer cannot edit
 * the sheet. It says why when it refuses, and then answers `false`.
 */
export function useFieldChanges(): ((changes: readonly FieldChange[]) => AppliedChanges | false) | null {
  const scope = useContext(SheetChangesContext);
  const sheet = scope?.sheet;
  const t = useTranslations("renderer.changes");
  const { resolveI18n } = useSchemaI18n();

  const write = useCallback((update: (data: CharacterData) => CharacterData) => {
    if (sheet?.updateData) {
      sheet.updateData((data) => changedKeys(data, update(data)));
    } else if (scope) {
      // A host with `setData` alone: answer from what is shown, write over what it holds
      update(scope.rendered.current);
      scope.sheet.setData?.(update);
    }
    sheet?.onBlur?.();
  }, [scope, sheet]);

  const run = useCallback((changes: readonly FieldChange[]): AppliedChanges | false => {
    let outcome: FieldChangesOutcome | undefined;
    write((data) => {
      const result = applyFieldChanges(data, changes, { fields: sheet?.schema.fields ?? {}, formulaRuntime: sheet?.formulaRuntime });
      outcome ??= result;
      return result.ok ? result.data : data;
    });
    if (outcome?.ok) {
      const { changed } = outcome;
      return {
        changed,
        undo: () => {
          let complete = false;
          write((data) => {
            const undone = undoFieldChanges(data, changed);
            complete = undone.complete;
            return undone.data;
          });
          return complete;
        },
      };
    }
    if (outcome?.reason === "insufficient") {
      const { field, needed, available } = outcome;
      toast.error(t("insufficient", { field: resolveI18n(field.label) || field.id, needed, available }));
    } else {
      console.error("[Sheet] Changes refused:", outcome?.problem ?? "the sheet took no write");
      toast.error(t("failed"));
    }
    return false;
  }, [sheet, write, t, resolveI18n]);

  return sheet?.editable && !sheet.printMode && (sheet.updateData || sheet.setData) ? run : null;
}
