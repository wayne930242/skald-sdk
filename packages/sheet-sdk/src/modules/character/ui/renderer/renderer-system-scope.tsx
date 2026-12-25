"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useSystemOptional } from "@skald/sheet-sdk/components/providers/system-provider";

const RendererSystemIdContext = createContext<string | undefined>(undefined);

/**
 * Names the System whose scoped field renderers a render-only host uses when it mounts no
 * SystemProvider (an organization sheet: ADR 0014 renders the template with no System runtime).
 * A SystemProvider around the renderer still wins.
 */
export function RendererSystemScope({ systemId, children }: { systemId: string; children: ReactNode }) {
  return <RendererSystemIdContext.Provider value={systemId}>{children}</RendererSystemIdContext.Provider>;
}

/** The System id that keys scoped field renderers: the loaded System's, else the host's scope. */
export function useRendererSystemId(): string | undefined {
  const scoped = useContext(RendererSystemIdContext);
  return useSystemOptional()?.systemId ?? scoped;
}
