import { Check, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { PendingSpinner } from "./inline-pending";

export function SyncPill({ state }: { state: "syncing" | "saved" | "offline" }) {
  const t = useTranslations("common.pending");
  return (
    <span
      role="status"
      data-state={state}
      className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-xs"
    >
      {state === "syncing" ? (
        <PendingSpinner />
      ) : state === "saved" ? (
        <Check aria-hidden className="size-3.5" />
      ) : (
        <WifiOff aria-hidden className="size-3.5" />
      )}
      {t(state)}
    </span>
  );
}
