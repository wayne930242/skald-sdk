/**
 * A capability the host app lends to sheet code: a backend write, a route, a licensed engine.
 * Sheet code (the renderer, rolls, print, plugins) names what it needs with a port; the app
 * registers the implementations once: in React with `HostPortsProvider` (`../ui/host-ports.tsx`),
 * on the server as a list of bindings read with `hostPortReader`. A host that lacks one (the local
 * previewer, a test) leaves it out, and its consumer shows that the feature is unavailable instead
 * of reaching a backend it does not have. No React here, so a server module may define and read ports.
 */
export interface HostPort<T> {
  readonly id: string;
  /** Carries `T` for type inference only; never set. */
  readonly __value?: T;
}

export function defineHostPort<T>(id: string): HostPort<T> {
  return { id };
}

/** One registration: the port and the host's implementation of it. */
export interface HostPortBinding {
  readonly id: string;
  readonly value: unknown;
}

export function bindHostPort<T>(port: HostPort<T>, value: T): HostPortBinding {
  return { id: port.id, value };
}

/** The host's implementation of a port, or null when it binds none. */
export type HostPortReader = <T>(port: HostPort<T>) => T | null;

/** Reads `bindings` outside React (a later binding of the same port wins). */
export function hostPortReader(bindings: readonly HostPortBinding[]): HostPortReader {
  const ports = new Map(bindings.map((binding) => [binding.id, binding.value]));
  return <T,>(port: HostPort<T>) => (ports.has(port.id) ? (ports.get(port.id) as T) : null);
}
