"use client";

import type { CocTrackedResourceField } from "@skald/types/schema";
import {
  useSchema,
  useFieldValue,
  useFieldSetter,
  useFieldBlur,
  useDerivedFormulaValue,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { TrackedResourceInput } from "@skald/sheet-sdk/modules/character/ui/fields";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { pulpAdjustedMax } from "@skald/system-coc7e/sheet/pulp-hp";

/**
 * Hook to collect status markers data
 */
function useStatusMarkers(
  markers: Array<{ id: string; label: string }> | undefined,
  setValue: (path: string, value: unknown) => void,
  resolveI18n: (text: string | undefined) => string,
) {
  const { data } = useSchema();

  if (!markers) return undefined;

  return markers.map((marker) => ({
    id: marker.id,
    label: resolveI18n(marker.label),
    checked: (data[marker.id] as boolean) || false,
    onChange: (checked: boolean) => setValue(marker.id, checked),
  }));
}

export function CocTrackedResourceFieldRenderer({
  field,
}: FieldRendererProps<CocTrackedResourceField>) {
  const { resolveI18n } = useSchemaI18n();
  const currentPath = field.currentValue || `${field.id}.current`;
  const current = useFieldValue<number>(currentPath) ?? 0;
  const setValue = useFieldSetter();
  const onBlur = useFieldBlur();
  const { editable, data, viewMode } = useSchema();
  const derivedMax = useDerivedFormulaValue(`${field.id}_max`);

  const persistedMax = useFieldValue<number>(`${field.id}.max`);
  const maxValue =
    typeof field.maxValue === "number"
      ? field.maxValue
      : typeof derivedMax?.value === "number"
        ? derivedMax.value
        : persistedMax;

  // Pulp HP doubles the max; the follow effect uses the same helper
  const max =
    pulpAdjustedMax(
      field.id,
      typeof maxValue === "number" ? maxValue : undefined,
      data,
    ) ?? 0;

  const statusMarkers = useStatusMarkers(field.statusMarkers, setValue, resolveI18n);
  const hasTrackBoxes = field.showTrackBoxes && max > 0;

  const handleCurrentChange = (value: number) => {
    setValue(currentPath, value);
    onBlur?.();
  };

  return (
    <TrackedResourceInput
      label={resolveI18n(field.label) || ""}
      current={current}
      max={max}
      onCurrentChange={handleCurrentChange}
      showTrackBoxes={hasTrackBoxes}
      trackBoxSize={field.trackBoxSize as "xs" | "sm" | "md"}
      statusMarkers={statusMarkers}
      editable={editable}
      variant="vertical"
      viewMode={viewMode}
    />
  );
}
