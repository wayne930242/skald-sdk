import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { SkeletonRegion } from "./skeleton-region";

export type PanelVariant = "list" | "chat" | "form";

export function PanelContent({ variant }: { variant: PanelVariant }) {
  if (variant === "form") {
    return (
      <div className="grid content-start gap-5 p-4">
        <Skeleton className="h-5 w-1/3" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-2">
            <Skeleton className="h-3 w-1/4" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    );
  }
  const chat = variant === "chat";
  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <Skeleton className="h-5 w-1/3" />
      <div className="grid flex-1 content-start gap-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-start gap-3">
            <Skeleton className={chat ? "size-8 rounded-full" : "size-10"} />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className={i % 2 ? "h-4 w-1/2" : "h-4 w-3/4"} />
            </div>
          </div>
        ))}
      </div>
      {chat && <Skeleton className="mt-auto h-12 w-full rounded-btn" />}
    </div>
  );
}

export function PanelSkeleton({
  variant = "list",
  label,
  className,
}: {
  variant?: PanelVariant;
  label?: string;
  className?: string;
}) {
  return (
    <SkeletonRegion className={className} label={label}>
      <PanelContent variant={variant} />
    </SkeletonRegion>
  );
}
