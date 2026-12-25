import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { PendingSpinner } from "./inline-pending";

interface StepProgressProps {
  steps: readonly string[];
  /** Zero-based active step; steps.length means all done. */
  current: number;
}

export function StepProgress({ steps, current }: StepProgressProps) {
  const t = useTranslations("common.pending");
  return (
    <ol aria-label={t("steps")} className="space-y-2 text-sm">
      {steps.map((label, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        return (
          <li
            key={index}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
            className="flex items-center gap-2 data-[state=current]:font-medium data-[state=upcoming]:text-muted-foreground"
          >
            {state === "done" ? (
              <Check aria-hidden className="size-4" />
            ) : state === "current" ? (
              <PendingSpinner />
            ) : (
              <span aria-hidden className="w-4 text-center">
                {index + 1}
              </span>
            )}
            {label}
            <span className="sr-only"> — {t(state)}</span>
          </li>
        );
      })}
    </ol>
  );
}
