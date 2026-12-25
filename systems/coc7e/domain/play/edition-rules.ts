import { COC7E_CLASSIC_SLUG, type Coc7eFamilySlug } from "@skald/types/system";
import { hostEditionRules } from "./host-edition";
import type { SanLossScope, SanPrompt, SanWrites } from "./san-loss";

/** What another edition reads from a card for its sanity rules. Only its own rules know the rest. */
export interface HostSanEdition {
  system: Exclude<Coc7eFamilySlug, "coc7e">;
  [field: string]: unknown;
}

/** How one investigator takes a sanity loss. */
export interface SanRules {
  /** The losses that count together. */
  scope: SanLossScope;
  /** Losing a fifth of this has a lasting effect. */
  basis: number;
  /** One loss at or above this asks for an INT roll. */
  singleLoss: number;
  /** No further loss for now. */
  immune: boolean;
  /** The lasting effect, and whether it holds already. */
  lasting: { active: boolean; writes: SanWrites; prompt: SanPrompt };
}

/** What follows whatever the investigator's state was. */
export interface SanOutcomes {
  /** The INT roll succeeded. */
  realised: { writes: SanWrites; prompt: SanPrompt };
  /** SAN reached 0. */
  lost: SanWrites;
}

/** The rules of another edition in the family, which a host may add. */
export interface HostEditionRules {
  scope: SanLossScope;
  outcomes: SanOutcomes;
  /** A schema with one of these status markers plays by this edition. */
  markers: readonly string[];
  /** The status shown at 0 SAN. */
  zeroSanFlag: string;
  /** A fixed gain for an improvement. */
  fixedImprovement: number;
  sanEdition(data: Record<string, unknown>, pow: number): HostSanEdition;
  sanRules(edition: HostSanEdition): SanRules;
}

/** Null for the classic edition, and for every card on a host without another one. */
export const hostRulesOf = (system: Coc7eFamilySlug): HostEditionRules | null =>
  system === COC7E_CLASSIC_SLUG ? null : hostEditionRules;

/** The losses this edition's counter holds. */
export const sanLossScope = (system: Coc7eFamilySlug): SanLossScope => hostRulesOf(system)?.scope ?? "day";
