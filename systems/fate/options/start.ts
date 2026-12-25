import { FATE_CUSTOM_OPTION, FATE_SEVERITIES, type FateAxisValue, type FateAxisValues } from "../domain/custom";
import { fateAxisOptions, type FatePresetAxis, type FatePresetCatalog, type FatePresetLabels } from "../domain/presets";

/**
 * The labels with the System's own names of its standard skills (`skill.<id>` of the Fate
 * messages), which the preset labels leave out: what a custom list started from a catalog list
 * names its skills with.
 */
export function withSystemSkillNames(labels: FatePresetLabels, skillMessages: Readonly<Record<string, unknown>>): FatePresetLabels {
  const names = Object.fromEntries(Object.entries(skillMessages).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  return { ...labels, skills: { ...names, ...labels.skills } };
}

/**
 * Where 「自訂」 starts: the catalog option the GM had picked, as a form value, so a custom rule
 * is the book's rule with a few changes. An option that is off (no extreme consequences, no gear
 * ratings, no scale) starts from the axis's first option that is on. Names come from the labels
 * in the GM's language and are the GM's to change. A list keeps the book's skill ids, so a card's
 * ratings and stress links carry over; skills the GM adds get `c-` ids.
 */
export function fateCustomStart<A extends FatePresetAxis>(
  axis: A, optionId: string, catalog: FatePresetCatalog, labels: FatePresetLabels,
): FateAxisValue<A> {
  const options = fateAxisOptions(catalog, axis) as readonly { id: string; enabled?: boolean }[];
  const picked = options.find((option) => option.id === optionId && option.enabled !== false)
    ?? options.find((option) => option.enabled !== false)
    ?? options[0];
  return (START[axis] as (option: unknown, labels: FatePresetLabels) => FateAxisValue<A>)(picked, labels);
}

type Starter<A extends FatePresetAxis> = (option: never, labels: FatePresetLabels) => FateAxisValues[A];

const START: { [A in FatePresetAxis]: Starter<A> } = {
  skills(option: FatePresetCatalog["skillLists"][number], labels) {
    return {
      option: FATE_CUSTOM_OPTION,
      skills: option.skills.map((id) => {
        const physical = option.trackLinks.physical === id;
        const mental = option.trackLinks.mental === id;
        const link = physical && mental ? "both" as const : physical ? "physical" as const : mental ? "mental" as const : undefined;
        return { id, name: labels.skills[id] ?? id, ...(link ? { link } : {}) };
      }),
    };
  },
  allocation(option: FatePresetCatalog["allocations"][number]) {
    return option.kind === "pointBuy"
      ? { option: FATE_CUSTOM_OPTION, method: "pointBuy", budget: option.budget, cap: option.cap }
      : { option: FATE_CUSTOM_OPTION, method: "shape", ranks: option.slots.map(({ rank, count }) => ({ rank, count })), cap: option.cap };
  },
  stress(option: FatePresetCatalog["stress"][number]) {
    const thresholds = option.thresholds.map(({ min, boxes }) => ({ min, boxes }));
    if (!thresholds.some((row) => row.min === 0)) thresholds.unshift({ min: 0, boxes: option.defaultBoxes });
    return { option: FATE_CUSTOM_OPTION, tracks: option.tracks.length === 1 ? "unified" : "split", thresholds };
  },
  injuries(option: FatePresetCatalog["injuryModels"][number], labels) {
    if (option.kind === "conditions") {
      return {
        option: FATE_CUSTOM_OPTION,
        model: "conditions",
        conditions: option.conditions.map((condition) => ({
          id: condition.id,
          name: labels.conditions[condition.id] ?? condition.id,
          severity: condition.severity,
          value: condition.value,
          boxes: condition.boxes,
          ...(condition.hitKinds?.length === 1 ? { track: condition.hitKinds[0] } : {}),
        })),
      };
    }
    const values = Object.fromEntries(FATE_SEVERITIES.flatMap((severity) => {
      const slot = option.slots.find((each) => each.severity === severity);
      return slot ? [[severity, slot.value]] : [];
    }));
    const extra = option.extraSlots[0];
    return { option: FATE_CUSTOM_OPTION, model: "consequences", ...values, ...(extra?.min !== undefined && values.mild !== undefined ? { extraMild: extra.min } : {}) };
  },
  extreme(option: FatePresetCatalog["extreme"][number]) {
    return { option: FATE_CUSTOM_OPTION, value: option.enabled ? option.value : 8 };
  },
  ratings(option: FatePresetCatalog["ratings"][number]) {
    return option.enabled
      ? { option: FATE_CUSTOM_OPTION, min: option.min, max: option.max, weaponOnTie: option.weaponOnTie, armorZeroBoost: option.armorZeroBoost }
      : { option: FATE_CUSTOM_OPTION, min: 0, max: 4, weaponOnTie: true, armorZeroBoost: true };
  },
  scale(option: FatePresetCatalog["scale"][number], labels) {
    const perTier = (id: string) => option.modes.find((mode) => mode.id === id)?.perTier ?? 0;
    return {
      option: FATE_CUSTOM_OPTION,
      tiers: option.tiers.map((id) => ({ id, name: labels.scaleTiers[id] ?? id })),
      beforeRoll: perTier("beforeRoll"),
      afterSuccess: perTier("afterSuccess"),
      freeInvokes: perTier("freeInvokes"),
    };
  },
};
