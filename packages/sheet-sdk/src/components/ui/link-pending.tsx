"use client";

import { useLinkStatus } from "next/link";
import { InlinePending, type InlinePendingProps } from "./inline-pending";

/** Render inside the Link whose navigation this indicator tracks. */
export function LinkPending(props: InlinePendingProps) {
  return useLinkStatus().pending ? <InlinePending {...props} /> : null;
}
