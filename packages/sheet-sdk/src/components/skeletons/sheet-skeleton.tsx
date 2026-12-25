import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { PanelContent } from "./panel-skeleton";
import { SkeletonRegion } from "./skeleton-region";

export function SheetContent() {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 p-4">
      <div className="flex items-center gap-3 rounded-card border bg-card p-4">
        <Skeleton className="size-14 rounded-full" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-4 w-1/4" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-card border bg-card">
          <PanelContent variant="form" />
        </div>
        <div className="rounded-card border bg-card">
          <PanelContent variant="list" />
        </div>
      </div>
    </div>
  );
}

export function SheetSkeleton({ label }: { label?: string }) {
  return (
    <SkeletonRegion label={label} className="flex-1">
      <div className="flex h-14 items-center justify-between gap-4 border-b px-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-8 w-24 rounded-btn" />
      </div>
      <SheetContent />
    </SkeletonRegion>
  );
}
