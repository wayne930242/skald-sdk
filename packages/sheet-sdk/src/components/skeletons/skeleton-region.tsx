import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

/** One announcement per loading boundary, never one per placeholder. */
export function SkeletonRegion({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  const t = useTranslations("common");
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label ?? t("loading")}</span>
      {children}
    </div>
  );
}
