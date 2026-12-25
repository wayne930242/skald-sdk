export interface SkillRollActions {
  roll: () => void;
  /** Opens this check's own one-roll options. Absent for tap-only checks. */
  adjust?: () => void;
}

export interface SkillChip extends SkillRollActions {
  name: string;
  /** The target value on the card now; none when the card does not show one */
  value?: number;
}
