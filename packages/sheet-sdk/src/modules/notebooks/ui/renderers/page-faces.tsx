"use client";

import { useState, type ReactNode, type Ref } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { PageSide } from "./use-page-turn";

interface PageFacesProps {
  front: ReactNode;
  back: ReactNode;
  side: PageSide | null;
  /** Gets the face that shows. */
  shown: Ref<HTMLDivElement>;
  /** Above the faces of a page with a back. */
  children?: ReactNode;
}

/** Both faces are there, so that both are printed; the one that is turned away can be neither seen nor reached. */
export function PageFaces({ front, back, side, shown, children }: PageFacesProps) {
  // What opens on the side it was turned to (the full screen) has not been turned there: only a turn that is seen moves.
  const [opened] = useState(side);
  const [moved, setMoved] = useState(false);
  if (side !== opened && !moved) setMoved(true);
  if (back === null) return <div ref={shown}>{front}</div>;
  const flipped = side === "back";
  const turned = moved && side !== null ? "" : undefined;
  return (
    <div data-page-faces="" className="min-w-0 wrap-anywhere [&_img]:h-auto [&_img]:max-w-full [&_pre]:whitespace-pre-wrap">
      {children}
      <div ref={flipped ? null : shown} inert={flipped} aria-hidden={flipped} data-turned={flipped ? undefined : turned}
        className={flipped ? "hidden print:block" : undefined}>
        {front}
      </div>
      <div ref={flipped ? shown : null} inert={!flipped} aria-hidden={!flipped} data-turned={flipped ? turned : undefined}
        className={cn(!flipped && "hidden print:block", "print:mt-6")}>
        {back}
      </div>
    </div>
  );
}
