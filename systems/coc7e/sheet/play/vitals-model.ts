import type { CocTrackedResourceField, Field } from "@skald/types/schema";
import { COC7E_CLASSIC_SLUG, type Coc7eFamilySlug } from "@skald/types/system";
import { COC_PLAY_PATHS as paths } from "../../domain/play/paths";
import { hostRulesOf } from "../../domain/play/edition-rules";
import { sanLossProgress, sanRules, type SanLossEntry, type SanProgress } from "../../domain/play/san-loss";
import { sanEditionOf } from "../../domain/play/san-edition";
import { numeric, objectValue, type PlayVitals } from "../../domain/play/vitals";

export type VitalId = keyof PlayVitals;
export const VITALS: readonly VitalId[] = ["hp", "san", "mp", "luck"];

type Fields = Readonly<Record<string, Field>> | undefined;

const FIELD_OF: Record<VitalId, string> = { hp: "hp", san: "san", mp: "mp", luck: "luck_track" };

function tracked(fields: Fields, id: string): CocTrackedResourceField | undefined {
  const field = fields?.[id];
  return field?.type === "coc-tracked-resource" ? field : undefined;
}

/** Where a vital's current value is stored: the schema's `currentValue`, as the play model reads it. */
export function vitalPath(fields: Fields, vital: VitalId): string {
  return tracked(fields, FIELD_OF[vital])?.currentValue || paths[`${vital}Current`];
}

/**
 * The highest value a write may set: Luck tops out at 99, the others at their maximum. A maximum
 * of 0 is a card whose characteristics are not set yet (`Infinity`: no cap until they are).
 */
export function vitalTop(vital: VitalId, max: number): number {
  if (vital === "luck") return 99;
  return max > 0 ? max : Infinity;
}

/**
 * A typed or stepped value kept between 0 and the cap. A step down from above a lowered maximum
 * goes down by one (to `value`), not to the maximum.
 */
export function clampVital(vital: VitalId, value: number, max: number, current?: number): number {
  const top = vitalTop(vital, max);
  const next = Math.max(0, Math.round(value));
  if (current !== undefined && next < current) return next;
  return Math.min(top, next);
}

export interface StatusMarker {
  id: string;
  /** The schema marker's label (an i18n reference), absent for the play view's own flags. */
  label?: string;
  /** Where the flag is stored. */
  path: string;
  /** Derived from other values: shown, never toggled. */
  derived?: boolean;
}

/** The statuses a player can mark: the schema's HP and SAN markers, then the edition's own. */
export function statusMarkers(fields: Fields, slug: Coc7eFamilySlug): StatusMarker[] {
  const markers: StatusMarker[] = [
    ...(tracked(fields, "hp")?.statusMarkers ?? []),
    ...(tracked(fields, "san")?.statusMarkers ?? []),
  ].map(({ id, label }) => ({ id, label, path: id }));
  if (slug === COC7E_CLASSIC_SLUG) markers.push({ id: "indefinite", path: paths.indefinite });
  const zeroSanFlag = hostRulesOf(slug)?.zeroSanFlag;
  if (zeroSanFlag) markers.push({ id: zeroSanFlag, path: "", derived: true });
  return markers;
}

export interface SanNote extends SanProgress {
  /** One loss at or above this asks for an INT roll. */
  singleLoss: number;
}

/** The SAN loss counter and the edition's one-loss threshold. */
export function sanNote(
  slug: Coc7eFamilySlug,
  data: Record<string, unknown>,
  sanCurrent: number,
  history: readonly SanLossEntry[],
): SanNote {
  const pow = numeric(objectValue(data.pow)?.value) ?? numeric(data.pow) ?? 0;
  const edition = sanEditionOf(slug, data, sanCurrent, history, pow);
  return { ...sanLossProgress(edition, history), singleLoss: sanRules(edition).singleLoss };
}
