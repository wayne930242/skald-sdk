import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@skald/sheet-sdk/components/ui/card";
import { PanelContent } from "./panel-skeleton";
import { SkeletonRegion } from "./skeleton-region";

export function HeroSkeleton({ showButton = false }: { showButton?: boolean }) {
  return (
    <div className="shell-wrap flex flex-col gap-4 pb-4 pt-7 sm:flex-row sm:items-end sm:justify-between sm:pb-6 md:pt-14">
      <div className="grid gap-3">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-4 w-36" />
      </div>
      {showButton && <Skeleton className="h-11 w-36 rounded-btn" />}
    </div>
  );
}

export function FilterPillsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-9 w-20 rounded-full" />
      ))}
    </div>
  );
}

export function SystemCardSkeleton() {
  return (
    <Card>
      <CardHeader className="gap-3">
        <Skeleton className="size-12" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
      </CardHeader>
      <CardContent className="grid gap-4">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-10 w-32 rounded-btn" />
      </CardContent>
    </Card>
  );
}

export function CharacterCardSkeleton() {
  return (
    <Card>
      <CardContent className="grid gap-5">
        <div className="flex items-center gap-3">
          <Skeleton className="size-12 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-8 w-24 rounded-btn" />
      </CardContent>
    </Card>
  );
}

export function GridSkeleton({
  count = 6,
  variant = "system",
}: {
  count?: number;
  variant?: "system" | "character";
}) {
  const character = variant === "character";
  const Tile = character ? CharacterCardSkeleton : SystemCardSkeleton;
  return (
    <div
      className={
        character ? "grid gap-5 md:grid-cols-2 lg:grid-cols-3" : "grid gap-5 md:grid-cols-2"
      }
    >
      {Array.from({ length: count }, (_, i) => (
        <Tile key={i} />
      ))}
    </div>
  );
}

type ListVariant = "home" | "characters" | "tables" | "sheets";
interface ListProps {
  variant?: ListVariant;
  gridCount?: number;
  filterCount?: number;
  label?: string;
}

function ListContent({ variant = "sheets", gridCount = 6, filterCount = 3 }: ListProps) {
  if (variant === "home")
    return (
      <div className="grid gap-6">
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="grid content-start gap-5 rounded-card border bg-card p-7">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-10 w-32" />
          </div>
          <div className="rounded-card border bg-card">
            <PanelContent variant="list" />
          </div>
        </div>
        <Skeleton className="h-5 w-32" />
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid gap-2 rounded-card border bg-card p-5">
              <Skeleton className="size-10 rounded-full" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div className="grid gap-6">
      <FilterPillsSkeleton count={filterCount} />
      {variant === "tables" ? (
        <div className="divide-y border-y">
          {Array.from({ length: gridCount }, (_, i) => (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-5 md:grid-cols-[2.4fr_1.3fr_1.3fr_1.6fr_104px] md:px-4"
            >
              <Skeleton className="h-6 w-2/3" />
              {[0, 1, 2].map((j) => (
                <Skeleton key={j} className="hidden h-4 w-2/3 md:block" />
              ))}
              <Skeleton className="h-9 w-20" />
            </div>
          ))}
        </div>
      ) : (
        <GridSkeleton
          count={gridCount}
          variant={variant === "characters" ? "character" : "system"}
        />
      )}
    </div>
  );
}

/** Body only, when the page header is already available. */
export function ListSkeleton({ label, ...props }: ListProps) {
  return (
    <SkeletonRegion label={label}>
      <ListContent {...props} />
    </SkeletonRegion>
  );
}

interface PageProps extends Omit<ListProps, "variant"> {
  variant?: ListVariant | "system" | "character";
  showHeroButton?: boolean;
}
export function PageSkeleton({ label, variant = "sheets", showHeroButton, ...props }: PageProps) {
  const list = variant === "system" ? "sheets" : variant === "character" ? "characters" : variant;
  return (
    <SkeletonRegion label={label}>
      <HeroSkeleton showButton={showHeroButton ?? list !== "sheets"} />
      <main className="shell-wrap pb-16">
        <ListContent {...props} variant={list} />
      </main>
    </SkeletonRegion>
  );
}
