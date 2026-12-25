import { cn } from "@skald/sheet-sdk/lib/utils";

interface ValueFaceProps {
  marker: string;
  current: number;
  max?: number;
  large: boolean;
  overridden?: boolean;
  title?: string;
  className?: string;
}

export function ValueFace({ marker, current, max, large, overridden, title, className }: ValueFaceProps) {
  return (
    <span className="inline-flex items-baseline">
      <span className={cn("font-semibold tabular-nums", large ? "text-3xl" : "text-2xl", className)}>{current}</span>
      {max !== undefined && <span className="text-sm text-muted-foreground tabular-nums">/{max}</span>}
      {overridden && <span className="ml-0.5 text-xs text-amber-600 dark:text-amber-300" title={title} {...{ [`data-${marker}-overridden`]: true }}>*</span>}
    </span>
  );
}
