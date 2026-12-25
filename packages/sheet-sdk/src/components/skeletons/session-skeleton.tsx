import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { PanelContent } from "./panel-skeleton";
import { SheetContent } from "./sheet-skeleton";
import { SkeletonRegion } from "./skeleton-region";

export function SessionSkeleton({ label }: { label?: string }) {
  return (
    <SkeletonRegion
      label={label}
      className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
    >
      <div className="flex h-14 items-center gap-3 border-b px-4">
        <Skeleton className="size-9" />
        <Skeleton className="h-5 w-36" />
        <Skeleton className="ml-auto h-8 w-20 rounded-full" />
      </div>
      {/* The phone opens on chat. In split mode the sheet workspace is to its right. */}
      <div className="grid min-h-0 md:grid-cols-[minmax(0,1fr)_minmax(24rem,40%)]">
        <div className="overflow-hidden">
          <PanelContent variant="chat" />
        </div>
        <div className="hidden overflow-hidden bg-card md:block">
          <div className="flex gap-2 p-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-8 w-20 rounded-btn" />
            ))}
          </div>
          <SheetContent />
        </div>
      </div>
    </SkeletonRegion>
  );
}
