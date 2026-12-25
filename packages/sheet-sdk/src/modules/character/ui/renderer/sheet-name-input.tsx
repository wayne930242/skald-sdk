"use client";

import { useContext, type ReactNode } from "react";
import { SchemaStaticContext } from "./schema-context";

/** Hosts supply the same generator for a sheet's standard and plugin name inputs. */
export function SheetNameInput({ children }: { children: ReactNode }) {
  const action = useContext(SchemaStaticContext)?.nameAction;
  if (!action) return children;
  return <div className="flex min-w-0 items-center gap-2">
    <div className="min-w-0 flex-1">{children}</div>
    {action}
  </div>;
}
