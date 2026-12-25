import { createElement } from "react";
import dynamic from "next/dynamic";
import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";

/** Only a pool row needs its messages and chip renderer. */
export const PoolResult = dynamic(() => import("./pool-result").then((mod) => mod.PoolResult), {
  loading: () => createElement(InlinePending, { className: "h-[1lh] align-middle" }),
});
