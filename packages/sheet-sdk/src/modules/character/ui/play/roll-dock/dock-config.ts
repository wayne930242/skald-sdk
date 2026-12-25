import type { RollDockProps } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-dock";

/** What a system's dock adds to the desk's props (see `createSheetRollDock`). */
export interface SheetRollDockConfig {
  marker: string;
  autoExpand: (props: RollDockProps) => boolean;
  usePushHint: (() => string) | undefined;
}

/** Space kept between the dock and what it must not cover (the sticky top, the tapped row). */
export const DOCK_GAP = 8;
/** A panel never shrinks below this; on a very short screen it scrolls inside instead. */
export const MIN_PANEL = 160;
