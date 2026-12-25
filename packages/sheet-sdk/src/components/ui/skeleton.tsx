import { cn } from "@skald/sheet-sdk/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-muted motion-safe:animate-pulse rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }
