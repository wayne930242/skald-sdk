"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { HostPort, HostPortBinding } from "../domain/host-port";

/**
 * Host ports in React: sheet code reads a port (`../domain/host-port.ts`) with `useHostPort`; the
 * app registers the implementations once (`HostPortsProvider`).
 */
export { bindHostPort, defineHostPort, type HostPort, type HostPortBinding } from "../domain/host-port";

const HostPortsContext = createContext<ReadonlyMap<string, unknown>>(new Map());

/**
 * Registers `ports` for the tree below, on top of the enclosing provider's (an inner binding of
 * the same port wins). Pass a stable array (a module constant): a new array re-renders every
 * consumer.
 */
export function HostPortsProvider({ ports, children }: { ports: readonly HostPortBinding[]; children: ReactNode }) {
  const parent = useContext(HostPortsContext);
  const value = useMemo(() => {
    const merged = new Map(parent);
    for (const binding of ports) merged.set(binding.id, binding.value);
    return merged;
  }, [parent, ports]);
  return <HostPortsContext.Provider value={value}>{children}</HostPortsContext.Provider>;
}

const reportedMissing = new Set<string>();

/**
 * The host's implementation of `port`, or null when this host registers none. The consumer must
 * then show the feature as unavailable. In development an unregistered read is logged once per
 * port, so a host that forgot a registration finds out.
 */
export function useHostPort<T>(port: HostPort<T>): T | null {
  const ports = useContext(HostPortsContext);
  if (!ports.has(port.id)) {
    if (process.env.NODE_ENV === "development" && !reportedMissing.has(port.id)) {
      reportedMissing.add(port.id);
      console.warn(`[host-ports] "${port.id}" is not registered; its feature shows as unavailable.`);
    }
    return null;
  }
  return ports.get(port.id) as T;
}

/**
 * The host's implementation of a port it lends only sometimes (a session's opener of a tab the
 * viewer may not have), or null, without the development log `useHostPort` writes for a missing one.
 */
export function useOptionalHostPort<T>(port: HostPort<T>): T | null {
  const ports = useContext(HostPortsContext);
  return ports.has(port.id) ? (ports.get(port.id) as T) : null;
}
