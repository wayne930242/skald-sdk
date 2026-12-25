"use client";

import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { isInevitable, segmentArcs, type SegmentArc } from "../domain/segments";
import type { ClockKind } from "../domain/clock";
import { useTickGesture } from "./use-tick-gesture";

/** A point on the circle, `turn` clockwise from 12 o'clock. */
function point(radius: number, turn: number): [number, number] {
  const angle = turn * 2 * Math.PI;
  return [50 + radius * Math.sin(angle), 50 - radius * Math.cos(angle)];
}

/** The SVG path of one wedge of a pie of radius `radius` around (50, 50). */
export function wedgePath(arc: SegmentArc, radius = 46): string {
  if (arc.end - arc.start >= 1) {
    return `M 50 ${50 - radius} A ${radius} ${radius} 0 1 1 49.99 ${50 - radius} Z`;
  }
  const [x1, y1] = point(radius, arc.start);
  const [x2, y2] = point(radius, arc.end);
  const large = arc.end - arc.start > 0.5 ? 1 : 0;
  return `M 50 50 L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
}

interface ClockPieProps {
  kind: Exclude<ClockKind, "tug">;
  name: string;
  segments: number;
  /** null: the viewer may not see the progress (semi-hidden). */
  value: number | null;
  size?: "sm" | "md" | "lg";
  /** Ticks this clock; without it the pie is a picture. */
  onTick?: (delta: 1 | -1) => void;
  className?: string;
}

const SIZES = { sm: "size-8", md: "size-24", lg: "size-32" } as const;

/**
 * A clock face. Filled segments use the primary colour; a countdown's segments after 9:00 (the
 * "inevitable" zone) are tinted even while empty. With `onTick` the face is a button: click ticks
 * forward, right-click or a long press ticks back.
 */
export function ClockPie({ kind, name, segments, value, size = "md", onTick, className }: ClockPieProps) {
  const t = useTranslations("tableClocks.a11y");
  const gesture = useTickGesture((delta) => onTick?.(delta), !onTick);
  const arcs = segmentArcs(kind, segments);
  const label = value === null ? t("pieHidden", { name, segments: arcs.length }) : t("pie", { name, value, segments: arcs.length });
  const face = (
    <svg viewBox="0 0 100 100" className={cn(SIZES[size], "shrink-0")} aria-hidden="true" data-testid="clock-pie">
      {arcs.map((arc, index) => {
        const filled = value !== null && index < value;
        const doom = isInevitable(kind, index);
        return (
          <path
            key={index}
            d={wedgePath(arc)}
            data-filled={filled || undefined}
            data-inevitable={doom || undefined}
            className={cn(
              "stroke-background",
              filled ? (doom ? "fill-destructive" : "fill-primary") : doom ? "fill-destructive/15" : "fill-muted",
            )}
            strokeWidth={size === "sm" ? 5 : 2.5}
          />
        );
      })}
      <circle cx="50" cy="50" r="46" className="fill-none stroke-border" strokeWidth={size === "sm" ? 4 : 1.5} />
      {value === null && size !== "sm" && (
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground text-3xl">?</text>
      )}
    </svg>
  );
  if (!onTick) {
    return <span role="img" aria-label={label} className={cn("inline-flex", className)}>{face}</span>;
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={t("tickHint")}
      className={cn(
        "inline-flex touch-manipulation select-none rounded-full outline-none [-webkit-touch-callout:none]",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...gesture}
    >
      {face}
    </button>
  );
}
