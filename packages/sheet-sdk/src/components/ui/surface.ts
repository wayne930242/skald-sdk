/** The app paints these roles; callers still own layout and can override the paint. */
export interface SurfaceProps {
  "data-surface"?: "desk" | "paper" | "tray" | "key" | "live" | "ticket" | "disc";
}

/** Portals keep their position, animation and scroll bounds when opting into a surface. */
export function popoverPaint(props: SurfaceProps) {
  return !props["data-surface"] && "bg-popover text-popover-foreground rounded-md shadow-md";
}
