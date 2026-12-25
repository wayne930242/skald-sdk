export interface MysteryMoveRules {
  labelKey: string;
  countingGroups: readonly string[];
  minimumClues(complexity: number): number;
  outcome(total: number): { solved: boolean; tier: string };
  tierLabelKeys: Readonly<Record<string, string>>;
}
export interface MysteryRules {
  complexity?: { min: number; max: number; labelKey: string };
  theorize?: MysteryMoveRules;
  answerQuestion?: MysteryMoveRules;
}
