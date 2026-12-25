"use client";

import { Input } from "@skald/sheet-sdk/components/ui/input";
import { Label } from "@skald/sheet-sdk/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@skald/sheet-sdk/components/ui/radio-group";
import { Alert, AlertDescription } from "@skald/sheet-sdk/components/ui/alert";
import { AlertCircle } from "lucide-react";
import type { useTranslations } from "next-intl";
import type { AgeAdjustmentAttributes, AgeBracket, YouthReductionTarget } from "../../domain/types";
import type { validatePhysicalReduction } from "../../domain/age-adjustment";
import { Section } from "./age-adjustment-section";

export interface PhysicalAllocation {
  str: number;
  con: number;
  dex: number;
  siz: number;
}

interface AttributeInputProps {
  label: string;
  value: number;
  currentValue: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

function AttributeInput({
  label,
  value,
  currentValue,
  max,
  onChange,
  disabled = false,
}: AttributeInputProps) {
  // Max reduction is currentValue - 1 to ensure result > 0
  const effectiveMax = Math.min(max, currentValue - 1);
  const resultValue = currentValue - value;
  const isInvalid = resultValue <= 0;

  return (
    <div className="flex items-center gap-2">
      <Label className="w-12 text-sm font-medium">{label}</Label>
      <Input
        autoComplete="off"
        type="number"
        min={0}
        max={effectiveMax}
        value={value}
        onChange={(e) =>
          onChange(
            Math.max(0, Math.min(effectiveMax, parseInt(e.target.value) || 0)),
          )
        }
        disabled={disabled}
        className="w-20"
      />
      <span className="text-xs text-muted-foreground">
        / {effectiveMax}
        <span className={isInvalid ? "text-destructive ml-1" : "ml-1"}>
          → {resultValue}
        </span>
      </span>
    </div>
  );
}

interface PhysicalReductionStepProps {
  t: ReturnType<typeof useTranslations<"coc7e.ageAdjustment">>;
  bracket: AgeBracket;
  currentAttributes: AgeAdjustmentAttributes;
  physicalAllocation: PhysicalAllocation;
  youthChoice: YouthReductionTarget | undefined;
  physicalValidation: ReturnType<typeof validatePhysicalReduction>;
  handleYouthChoiceChange: (value: string) => void;
  handleAllocationChange: (attribute: keyof PhysicalAllocation, value: number) => void;
}

export function PhysicalReductionStep({
  t, bracket, currentAttributes, physicalAllocation, youthChoice,
  physicalValidation, handleYouthChoiceChange, handleAllocationChange,
}: PhysicalReductionStepProps) {
  const isYouth = bracket.physicalReductionTarget === "str_or_siz";
  return (
    <Section title={t("physicalReduction.title")}>
      <p className="text-sm text-muted-foreground mb-3">
        {t("physicalReduction.instructions", {
          total: bracket.physicalReduction,
        })}
      </p>

      {isYouth ? (
        // Youth: Radio choice between STR and SIZ
        <div className="space-y-4">
          <RadioGroup
            value={youthChoice}
            onValueChange={handleYouthChoiceChange}
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="str" id="youth-str" />
              <Label htmlFor="youth-str">
                {t("physicalReduction.reduceStr")} (STR:{" "}
                {currentAttributes.str})
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="siz" id="youth-siz" />
              <Label htmlFor="youth-siz">
                {t("physicalReduction.reduceSiz")} (SIZ:{" "}
                {currentAttributes.siz})
              </Label>
            </div>
          </RadioGroup>

          {youthChoice && (
            <AttributeInput
              label={youthChoice === "str" ? "STR" : "SIZ"}
              value={
                youthChoice === "str"
                  ? physicalAllocation.str
                  : physicalAllocation.siz
              }
              currentValue={
                youthChoice === "str"
                  ? currentAttributes.str
                  : currentAttributes.siz
              }
              max={bracket.physicalReduction}
              onChange={(value) =>
                handleAllocationChange(youthChoice, value)
              }
            />
          )}
        </div>
      ) : (
        // Normal: Distribute among STR, CON, DEX
        <div className="space-y-2">
          <AttributeInput
            label="STR"
            value={physicalAllocation.str}
            currentValue={currentAttributes.str}
            max={bracket.physicalReduction}
            onChange={(value) => handleAllocationChange("str", value)}
          />
          <AttributeInput
            label="CON"
            value={physicalAllocation.con}
            currentValue={currentAttributes.con}
            max={bracket.physicalReduction}
            onChange={(value) => handleAllocationChange("con", value)}
          />
          <AttributeInput
            label="DEX"
            value={physicalAllocation.dex}
            currentValue={currentAttributes.dex}
            max={bracket.physicalReduction}
            onChange={(value) => handleAllocationChange("dex", value)}
          />

          <div className="text-sm mt-2">
            {t("physicalReduction.allocated")}:{" "}
            <span
              className={
                physicalValidation.valid
                  ? "text-success"
                  : "text-warning"
              }
            >
              {physicalAllocation.str +
                physicalAllocation.con +
                physicalAllocation.dex}
            </span>{" "}
            / {bracket.physicalReduction}
          </div>
        </div>
      )}

      {!physicalValidation.valid && physicalValidation.errorCode && (
        <Alert variant="destructive" className="mt-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {t(`error.${physicalValidation.errorCode}`)}
          </AlertDescription>
        </Alert>
      )}
    </Section>
  );
}
