import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@skald/sheet-sdk/lib/utils";
import { PendingSpinner } from "./inline-pending";
import type { SurfaceProps } from "./surface";

const buttonVariants = cva(
  "touch:target-44 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-btn text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
        outline: "border bg-card text-foreground hover:bg-muted",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-11 px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
        "icon-xl": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

// Only pending-capable buttons wrap children in a label span, so the icon
// padding rule must target that span; plain buttons keep their old classes.
const pendingLabelPadding: Partial<Record<string, string>> = {
  default: "has-[[data-slot=button-label]>svg]:px-3",
  sm: "has-[[data-slot=button-label]>svg]:px-2.5",
  lg: "has-[[data-slot=button-label]>svg]:px-4",
};

function Button<AsChild extends boolean = false>({
  className,
  variant = "default",
  size = "default",
  asChild,
  pending,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & SurfaceProps & {
    asChild?: AsChild;
    /** Native buttons only. Use LinkPending inside a slotted navigation link. */
    pending?: AsChild extends true ? never : boolean;
  }) {
  const Comp = asChild ? Slot : "button";
  // A key keeps the variant's semantic fill. Other surfaces supply their own paint.
  const surface = props["data-surface"];
  const paint = surface && surface !== "key" ? null : variant;
  const hasPendingState = !asChild && pending !== undefined;

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(
        buttonVariants({ variant: paint, size }),
        !paint && variant === "outline" && "border",
        hasPendingState && ["relative", pendingLabelPadding[size ?? "default"]],
        className,
      )}
      {...props}
      {...(hasPendingState && {
        disabled: pending || props.disabled,
        "aria-busy": pending || props["aria-busy"],
      })}
    >
      {hasPendingState ? (
        <>
          <span
            data-slot="button-label"
            className={cn(
              "inline-flex items-center justify-center gap-[inherit]",
              pending && "opacity-0",
            )}
          >
            {children}
          </span>
          {pending && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 grid place-items-center"
            >
              <PendingSpinner />
            </span>
          )}
        </>
      ) : (
        children
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
