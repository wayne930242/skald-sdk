import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";

/** Decorative when another element already provides the status or accessible name. */
export function PendingSpinner() {
  return (
    <LoaderCircle
      aria-hidden="true"
      data-slot="pending-spinner"
      className="size-4 shrink-0 motion-safe:animate-spin"
    />
  );
}

export interface InlinePendingProps {
  label?: string;
  showLabel?: boolean;
  className?: string;
}

export function InlinePending({ label, showLabel = false, className }: InlinePendingProps) {
  const t = useTranslations("common");
  return (
    <span role="status" className={cn("inline-flex items-center gap-2", className)}>
      <PendingSpinner />
      <span className={showLabel ? undefined : "sr-only"}>{label ?? t("loading")}</span>
    </span>
  );
}
