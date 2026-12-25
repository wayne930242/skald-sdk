import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useCocPlay } from "../play-context";

type Data = Record<string, unknown>;

/** Apply a pure rule to the latest document. A skill list must include already-merged edits from other tabs. */
export function useLiveRuleUpdate() {
  const { editable, update } = useCocPlay();
  const { updateData, onBlur } = useSchemaStatic();
  return (apply: (current: Data) => Data) => {
    if (!editable) return;
    if (!updateData) return update(apply);
    if (updateData((current) => {
      const next = apply(current);
      return next === current ? null : Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== current[key]));
    })) onBlur?.();
  };
}
