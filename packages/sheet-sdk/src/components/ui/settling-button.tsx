"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Button } from "./button";

/** Long enough to cover a second press already on its way. */
export const SETTLE_MS = 600;

/**
 * A button that appears where another one just was, for a choice nobody may make by accident: it
 * stays disabled at first, so a press meant for the button it replaced does nothing. The delay
 * starts when it mounts: change its `key` when it is uncovered or the choice itself changes.
 */
export function SettlingButton({ disabled, ...props }: Omit<ComponentProps<typeof Button>, "asChild">) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return <Button {...props} disabled={disabled || !settled} />;
}
