"use client";

import { useState, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@skald/sheet-sdk/components/ui/dialog";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Section } from "./age-adjustment-section";
import { PhysicalReductionStep, type PhysicalAllocation } from "./physical-reduction-step";
import { Alert, AlertDescription } from "@skald/sheet-sdk/components/ui/alert";
import { Dices, Check, AlertCircle } from "lucide-react";
import type {
  AgeBracket,
  AgeAdjustmentAttributes,
  AgeAdjustmentState,
  EduImprovementResult,
  YouthReductionTarget,
} from "@skald/system-coc7e/public/types";
import {
  validatePhysicalReduction,
  rollEduImprovement,
  getAgeBracketDescription,
} from "@skald/system-coc7e/public/age-adjustment";

// ============================================================================
// Types
// ============================================================================

interface AgeAdjustmentModalProps {
  /** Whether modal is open */
  open: boolean;
  /** Called when modal should close */
  onOpenChange: (open: boolean) => void;
  /** The age bracket configuration */
  bracket: AgeBracket;
  /** Current attribute values */
  currentAttributes: AgeAdjustmentAttributes;
  /** Called when user applies adjustments */
  onApply: (state: AgeAdjustmentState) => void;
}

interface EduRollResultProps {
  result: EduImprovementResult;
  index: number;
}

function EduRollResult({ result, index }: EduRollResultProps) {
  const t = useTranslations("coc7e.ageAdjustment");

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">#{index + 1}:</span>
      <span className="font-mono">{result.roll}</span>
      {result.improved ? (
        <span className="text-success flex items-center gap-1">
          <Check className="w-3 h-3" />+{result.gain} EDU
        </span>
      ) : (
        <span className="text-muted-foreground">{t("noImprovement")}</span>
      )}
    </div>
  );
}

// ============================================================================
// Main Component
// ============================================================================

export function AgeAdjustmentModal({
  open,
  onOpenChange,
  bracket,
  currentAttributes,
  onApply,
}: AgeAdjustmentModalProps) {
  const t = useTranslations("coc7e.ageAdjustment");

  // State for physical reduction allocation
  const [physicalAllocation, setPhysicalAllocation] =
    useState<PhysicalAllocation>({
      str: 0,
      con: 0,
      dex: 0,
      siz: 0,
    });

  // State for youth reduction choice (STR or SIZ)
  const [youthChoice, setYouthChoice] = useState<
    YouthReductionTarget | undefined
  >(undefined);

  // State for EDU improvement rolls
  const [eduRolls, setEduRolls] = useState<EduImprovementResult[]>([]);
  const [currentEdu, setCurrentEdu] = useState(currentAttributes.edu);

  // Reset state when bracket changes
  const resetState = useCallback(() => {
    setPhysicalAllocation({ str: 0, con: 0, dex: 0, siz: 0 });
    setYouthChoice(undefined);
    setEduRolls([]);
    setCurrentEdu(currentAttributes.edu);
  }, [currentAttributes.edu]);

  // Calculate validation for physical reduction
  const physicalValidation = useMemo(() => {
    if (bracket.physicalReduction === 0) {
      return { valid: true };
    }

    if (bracket.physicalReductionTarget === "str_or_siz") {
      // Youth: must pick STR or SIZ
      const allocation =
        youthChoice === "str"
          ? { str: physicalAllocation.str, con: 0, dex: 0, siz: 0 }
          : youthChoice === "siz"
            ? { str: 0, con: 0, dex: 0, siz: physicalAllocation.siz }
            : { str: 0, con: 0, dex: 0, siz: 0 };
      return validatePhysicalReduction(bracket, allocation);
    }

    return validatePhysicalReduction(bracket, physicalAllocation);
  }, [bracket, physicalAllocation, youthChoice]);

  // Calculate remaining EDU rolls
  const remainingEduRolls = bracket.eduImprovementChecks - eduRolls.length;

  // Calculate total EDU improvement
  const totalEduGain = useMemo(() => {
    return eduRolls.reduce((sum, roll) => sum + roll.gain, 0);
  }, [eduRolls]);

  // Check if any physical reduction would cause value <= 0
  const physicalReductionValid = useMemo(() => {
    if (bracket.physicalReductionTarget === "str_or_siz") {
      if (youthChoice === "str") {
        return currentAttributes.str - physicalAllocation.str > 0;
      } else if (youthChoice === "siz") {
        return currentAttributes.siz - physicalAllocation.siz > 0;
      }
      return true;
    }
    return (
      currentAttributes.str - physicalAllocation.str > 0 &&
      currentAttributes.con - physicalAllocation.con > 0 &&
      currentAttributes.dex - physicalAllocation.dex > 0
    );
  }, [bracket, youthChoice, physicalAllocation, currentAttributes]);

  // Check if automatic APP reduction would cause value <= 0
  const appReductionValid = useMemo(() => {
    if (bracket.appReduction > 0) {
      return currentAttributes.app - bracket.appReduction > 0;
    }
    return true;
  }, [bracket.appReduction, currentAttributes.app]);

  // Check if automatic EDU reduction would cause value <= 0
  const eduReductionValid = useMemo(() => {
    if (bracket.eduReduction && bracket.eduReduction > 0) {
      return currentAttributes.edu - bracket.eduReduction > 0;
    }
    return true;
  }, [bracket.eduReduction, currentAttributes.edu]);

  // Check if can apply
  const canApply = useMemo(() => {
    // Physical reduction must be valid
    if (bracket.physicalReduction > 0 && !physicalValidation.valid) {
      return false;
    }

    // Youth must have chosen STR or SIZ
    if (bracket.physicalReductionTarget === "str_or_siz" && !youthChoice) {
      return false;
    }

    // All EDU rolls must be completed
    if (remainingEduRolls > 0) {
      return false;
    }

    // Physical reductions must not cause any value <= 0
    if (!physicalReductionValid) {
      return false;
    }

    // Automatic APP reduction must not cause value <= 0
    if (!appReductionValid) {
      return false;
    }

    // Automatic EDU reduction must not cause value <= 0
    if (!eduReductionValid) {
      return false;
    }

    return true;
  }, [
    bracket,
    physicalValidation,
    youthChoice,
    remainingEduRolls,
    physicalReductionValid,
    appReductionValid,
    eduReductionValid,
  ]);

  // Handle youth choice change
  const handleYouthChoiceChange = useCallback((value: string) => {
    setYouthChoice(value as YouthReductionTarget);
    // Reset allocation when choice changes
    setPhysicalAllocation({ str: 0, con: 0, dex: 0, siz: 0 });
  }, []);

  // Handle physical allocation change
  const handleAllocationChange = useCallback(
    (attr: keyof PhysicalAllocation, value: number) => {
      setPhysicalAllocation((prev) => ({
        ...prev,
        [attr]: value,
      }));
    },
    [],
  );

  // Handle EDU improvement roll
  const handleEduRoll = useCallback(() => {
    const result = rollEduImprovement(currentEdu);
    setEduRolls((prev) => [...prev, result]);
    if (result.improved) {
      setCurrentEdu((prev) => prev + result.gain);
    }
  }, [currentEdu]);

  // Handle apply
  const handleApply = useCallback(() => {
    const state: AgeAdjustmentState = {
      ageBracket: bracket.id,
      strReduction:
        bracket.physicalReductionTarget === "str_or_siz"
          ? youthChoice === "str"
            ? physicalAllocation.str
            : 0
          : physicalAllocation.str,
      conReduction:
        bracket.physicalReductionTarget === "str_or_siz"
          ? 0
          : physicalAllocation.con,
      dexReduction:
        bracket.physicalReductionTarget === "str_or_siz"
          ? 0
          : physicalAllocation.dex,
      sizReduction:
        bracket.physicalReductionTarget === "str_or_siz"
          ? youthChoice === "siz"
            ? physicalAllocation.siz
            : 0
          : undefined,
      appReduction: bracket.appReduction,
      eduReduction: bracket.eduReduction,
      eduImprovementResults: eduRolls,
      movModifier: bracket.movModifier,
      youthReductionChoice: youthChoice,
      applied: true,
    };

    onApply(state);
    onOpenChange(false);
  }, [
    bracket,
    physicalAllocation,
    youthChoice,
    eduRolls,
    onApply,
    onOpenChange,
  ]);

  // Handle dialog close
  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (!newOpen) {
        resetState();
      }
      onOpenChange(newOpen);
    },
    [onOpenChange, resetState],
  );

  const bracketDescription = getAgeBracketDescription(bracket, (key, values) =>
    t(`bracketSummary.${key}`, values),
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="md" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description", {
              minAge: bracket.minAge,
              maxAge: bracket.maxAge,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Bracket Summary */}
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{bracketDescription}</AlertDescription>
          </Alert>

          {/* Physical Reduction Section */}
          {bracket.physicalReduction > 0 && (
            <PhysicalReductionStep
              t={t}
              bracket={bracket}
              currentAttributes={currentAttributes}
              physicalAllocation={physicalAllocation}
              youthChoice={youthChoice}
              physicalValidation={physicalValidation}
              handleYouthChoiceChange={handleYouthChoiceChange}
              handleAllocationChange={handleAllocationChange}
            />
          )}

          {/* APP Reduction Section */}
          {bracket.appReduction > 0 && (
            <Section title={t("appReduction.title")}>
              <div className="flex items-center gap-2 text-sm">
                {appReductionValid ? (
                  <Check className="w-4 h-4 text-success" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-destructive" />
                )}
                <span>
                  APP {currentAttributes.app} →{" "}
                  {currentAttributes.app - bracket.appReduction} (-
                  {bracket.appReduction})
                </span>
              </div>
              {!appReductionValid && (
                <Alert variant="destructive" className="mt-2">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    {t("error.valueTooLow", { attr: "APP" })}
                  </AlertDescription>
                </Alert>
              )}
            </Section>
          )}

          {/* EDU Reduction Section (Youth only) */}
          {bracket.eduReduction && bracket.eduReduction > 0 && (
            <Section title={t("eduReduction.title")}>
              <div className="flex items-center gap-2 text-sm">
                {eduReductionValid ? (
                  <Check className="w-4 h-4 text-success" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-destructive" />
                )}
                <span>
                  EDU {currentAttributes.edu} →{" "}
                  {currentAttributes.edu - bracket.eduReduction} (-
                  {bracket.eduReduction})
                </span>
              </div>
              {!eduReductionValid && (
                <Alert variant="destructive" className="mt-2">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    {t("error.valueTooLow", { attr: "EDU" })}
                  </AlertDescription>
                </Alert>
              )}
            </Section>
          )}

          {/* EDU Improvement Section */}
          {bracket.eduImprovementChecks > 0 && (
            <Section title={t("eduImprovement.title")}>
              <p className="text-sm text-muted-foreground mb-3">
                {t("eduImprovement.instructions", {
                  checks: bracket.eduImprovementChecks,
                })}
              </p>

              <div className="space-y-2 mb-3">
                {eduRolls.map((result, index) => (
                  <EduRollResult key={index} result={result} index={index} />
                ))}
              </div>

              {remainingEduRolls > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleEduRoll}
                  className="flex items-center gap-2"
                >
                  <Dices className="w-4 h-4" />
                  {t("eduImprovement.roll")} ({remainingEduRolls}{" "}
                  {t("eduImprovement.remaining")})
                </Button>
              ) : (
                <div className="flex items-center gap-2 text-sm text-success">
                  <Check className="w-4 h-4" />
                  {t("eduImprovement.complete")}
                  {totalEduGain > 0 && (
                    <span className="ml-2">
                      ({t("eduImprovement.totalGain", { total: totalEduGain })})
                    </span>
                  )}
                </div>
              )}
            </Section>
          )}

          {/* MOV Modifier Section */}
          {bracket.movModifier !== 0 && (
            <Section title={t("movModifier.title")}>
              <div className="flex items-center gap-2 text-sm">
                <Check className="w-4 h-4 text-success" />
                <span>
                  MOV {bracket.movModifier > 0 ? "+" : ""}
                  {bracket.movModifier} ({t("movModifier.automatic")})
                </span>
              </div>
            </Section>
          )}

          {/* Luck Bonus Section */}
          {bracket.luckBonus === "roll_twice_take_higher" && (
            <Section title={t("luckBonus.title")}>
              <div className="flex items-center gap-2 text-sm">
                <Check className="w-4 h-4 text-info" />
                <span>{t("luckBonus.rollTwice")}</span>
              </div>
            </Section>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={handleApply} disabled={!canApply}>
            {t("apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
