"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@skald/sheet-sdk/components/ui/dialog";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dices, Check, X, RefreshCw } from "lucide-react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type {
  DiceRollResult,
  CheckResult,
  AttributeRollResult,
  SuccessLevel,
} from "@skald/dice";

interface DiceRollDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;

  /** Type of roll */
  type: "dice" | "check" | "attribute";

  /** Roll result - can be a single result or array for batch attribute rolls */
  result:
    | DiceRollResult
    | CheckResult
    | AttributeRollResult
    | AttributeRollResult[];

  /** Title override */
  title?: string;

  /** Description override */
  description?: string;

  /** Called when user accepts the roll */
  onAccept?: (
    result:
      | DiceRollResult
      | CheckResult
      | AttributeRollResult
      | AttributeRollResult[],
  ) => void;

  /** Called when user requests a reroll */
  onReroll?: () => void;

  /** Called when user rejects the roll */
  onReject?: () => void;

  /** Whether to show accept/reject buttons (default: true) */
  showActions?: boolean;
}

const SUCCESS_LEVEL_COLORS: Record<SuccessLevel, string> = {
  critical: "text-roll-critical",
  extreme: "text-roll-extreme",
  hard: "text-roll-hard",
  regular: "text-roll-regular",
  failure: "text-muted-foreground",
  fumble: "text-roll-fumble",
};

function DiceResultDisplay({ result }: { result: DiceRollResult }) {
  const t = useTranslations("dice.rollResult");

  return (
    <div className="space-y-2">
      <div className="text-center">
        <div className="text-4xl font-bold">{result.total}</div>
        <div className="text-sm text-muted-foreground">{result.expression}</div>
      </div>

      {result.dice.map((dieResult, idx) => (
        <div key={idx} className="flex items-center justify-center gap-2">
          <span className="text-sm text-muted-foreground">
            {dieResult.die.count}D{dieResult.die.sides}:
          </span>
          <div className="flex gap-1">
            {dieResult.rolls.map((roll, i) => (
              <span
                key={i}
                className="inline-flex items-center justify-center w-8 h-8 rounded bg-muted text-sm font-medium"
              >
                {roll}
              </span>
            ))}
          </div>
          <span className="text-sm">= {dieResult.subtotal}</span>
        </div>
      ))}

      {result.modifier !== 0 && (
        <div className="text-center text-sm text-muted-foreground">
          {t("modifier")}: {result.modifier > 0 ? "+" : ""}
          {result.modifier}
        </div>
      )}
    </div>
  );
}

function CheckResultDisplay({ result }: { result: CheckResult }) {
  const t = useTranslations("dice");

  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="text-5xl font-bold">{result.rolled}</div>
        <div
          className={cn(
            "text-xl font-semibold mt-2",
            SUCCESS_LEVEL_COLORS[result.successLevel],
          )}
        >
          {t(`successLevel.${result.successLevel}`)}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="p-2 rounded bg-muted">
          <div className="text-muted-foreground">
            {t("rollResult.target")}
          </div>
          <div className="font-medium">{result.target}</div>
        </div>
        <div className="p-2 rounded bg-muted">
          <div className="text-muted-foreground">
            {t("rollResult.hardThreshold")}
          </div>
          <div className="font-medium">{result.targetHalf}</div>
        </div>
        <div className="p-2 rounded bg-muted">
          <div className="text-muted-foreground">
            {t("rollResult.extremeThreshold")}
          </div>
          <div className="font-medium">{result.targetFifth}</div>
        </div>
      </div>
    </div>
  );
}

function AttributeResultDisplay({ result }: { result: AttributeRollResult }) {
  return (
    <div className="space-y-2">
      <div className="text-center">
        <div className="text-sm text-muted-foreground">
          {result.attribute.label}
        </div>
        <div className="text-4xl font-bold">{result.finalValue}</div>
        <div className="text-sm text-muted-foreground">
          {result.attribute.formula}
        </div>
      </div>

      <DiceResultDisplay result={result.diceResult} />
    </div>
  );
}

function MultipleAttributeResultDisplay({
  results,
}: {
  results: AttributeRollResult[];
}) {
  const t = useTranslations("dice.rollResult");
  const lowCount = results.filter((r) => r.finalValue < 50).length;
  const shouldSuggestReroll = lowCount >= 3;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2">
        {results.map((result) => {
          const isLow = result.finalValue < 50;
          return (
            <div
              key={result.attribute.id}
              className="text-center p-2 rounded bg-muted"
            >
              <div className="text-xs text-muted-foreground">
                {result.attribute.label}
              </div>
              <div
                className={cn(
                  "text-2xl font-bold",
                  isLow && "text-destructive",
                )}
              >
                {result.finalValue}
              </div>
            </div>
          );
        })}
      </div>
      <div className="text-center text-sm text-muted-foreground">
        {t("total")}: {results.reduce((sum, r) => sum + r.finalValue, 0)}
      </div>
      {shouldSuggestReroll && (
        <div className="text-center text-sm text-destructive">
          {t("rerollSuggestion", { count: lowCount })}
        </div>
      )}
    </div>
  );
}

export function DiceRollDialog({
  open,
  onOpenChange,
  type,
  result,
  title,
  description,
  onAccept,
  onReroll,
  onReject,
  showActions = true,
}: DiceRollDialogProps) {
  const t = useTranslations("dice.rollResult");
  const defaultTitles: Record<typeof type, string> = {
    dice: t("titleDice"),
    check: t("titleCheck"),
    attribute: t("titleAttribute"),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Dices className="h-5 w-5" />
            {title || defaultTitles[type]}
          </DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <div className="py-4">
          {type === "dice" && (
            <DiceResultDisplay result={result as DiceRollResult} />
          )}
          {type === "check" && (
            <CheckResultDisplay result={result as CheckResult} />
          )}
          {type === "attribute" &&
            (Array.isArray(result) ? (
              <MultipleAttributeResultDisplay
                results={result as AttributeRollResult[]}
              />
            ) : (
              <AttributeResultDisplay result={result as AttributeRollResult} />
            ))}
        </div>

        {showActions && (
          <DialogFooter className="flex gap-2 sm:gap-2">
            {onReroll && (
              <Button variant="outline" onClick={onReroll}>
                <RefreshCw className="h-4 w-4 mr-2" />
                {t("reroll")}
              </Button>
            )}
            {onReject && (
              <Button variant="outline" onClick={onReject}>
                <X className="h-4 w-4 mr-2" />
                {t("cancel")}
              </Button>
            )}
            {onAccept && (
              <Button onClick={() => onAccept(result)}>
                <Check className="h-4 w-4 mr-2" />
                {t("accept")}
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
