import type { ComponentType } from "react";
import type { AbstractIntlMessages } from "next-intl";
import type { RollFollowUpCharacter, RollFollowUpProps, RollFollowUpState } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import type { SanOutcome, SanPrompt } from "../domain/play/san-loss";

type Store = Pick<RollFollowUpProps, "state" | "updateState" | "roll">;

export type EffectsPanelProps = Store & Pick<RollFollowUpProps, "system"> & {
  character: RollFollowUpCharacter;
  threshold: number;
};

export interface SanIntOutcomeProps extends Store {
  /** What the INT roll brought. */
  prompts: readonly SanPrompt[];
}

export type SanConsequencesProps = EffectsPanelProps & {
  outcome: SanOutcome | "unrolled";
  /** The failed check costs the investigator a moment of control. */
  involuntary: boolean;
  /** What the loss brought. */
  prompts: readonly SanPrompt[];
};

/** What another edition shows under a SAN check, in place of the classic texts and parts. */
export interface HostEditionFollowUps {
  /** The statuses it may mark, each with a label (`status.<flag>`). */
  flags: readonly string[];
  /** The prompt of its lasting effect. */
  lastingPrompt: string;
  /** Message keys. */
  labels: Record<"immune" | "intTitle" | "intBody" | "intFailed" | "zero" | "progress" | "progressLeft", string>;
  /** A check whose loss is set by the rules: no loss to pick. */
  fixedLoss: (state: RollFollowUpState) => boolean;
  /** After the INT roll. */
  IntOutcome: ComponentType<SanIntOutcomeProps>;
  /** Under the loss. */
  Consequences: ComponentType<SanConsequencesProps>;
  /** Its labels, laid over the shared ones (`cocFollowUp.*`). */
  messages: (locale: "zh-TW" | "en") => Promise<AbstractIntlMessages>;
}
