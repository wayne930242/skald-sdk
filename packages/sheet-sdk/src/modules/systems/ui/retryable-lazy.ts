import { createElement, lazy, type ComponentType } from "react";

/** The renewal of each lazy component or cached load that has rejected. */
const rejected = new Set<() => void>();
let renewals = 0;
const renewalListeners = new Set<() => void>();

/**
 * `React.lazy` that can load again: React keeps a lazy component's first rejection for the life of
 * the page. A retry calls `renewFailedLoads` before it mounts the view again. A loader that caches
 * its promise must drop a rejected one too (`retryableLoad` does).
 */
export const retryableLazy: typeof lazy = (load) => {
  const make = () => lazy(() => {
    const pending = load();
    // Both callbacks: a loader may hand out its own thenable, which calls whichever applies.
    void pending.then(() => {}, () => { rejected.add(renew); });
    return pending;
  });
  let Current = make();
  const renew = () => { Current = make(); };
  function Retryable(props: object) {
    return createElement(Current as unknown as ComponentType<object>, props);
  }
  return Retryable as unknown as typeof Current;
};

/** A cached load made by `retryableLoad`. */
export interface RetryableLoad<T, K> {
  (key: K): Promise<T>;
  /**
   * Drops `key`'s load if it failed, so the next call loads again. For a caller outside render (an
   * effect, a server, a script), which has no retry button: call it before reading. Never call it
   * during render, except in the body of an outer `retryableLoad`, which runs once per attempt.
   */
  retry: (key: K) => void;
}

/**
 * A load cached per `key` (none: one load) that keeps its rejection until a retry: every call gives
 * the same promise, which React's `use` needs; dropping it on rejection would import without end.
 * `renewFailedLoads` drops it.
 */
export function retryableLoad<T, K = void>(load: (key: K) => Promise<T>): RetryableLoad<T, K> {
  const cache = new Map<K, Promise<T>>();
  const failed = new Map<K, () => void>();
  const read = (key: K) => {
    let pending = cache.get(key);
    if (!pending) {
      pending = load(key);
      cache.set(key, pending);
      // Handled here too, so a rejection nobody else reads is not reported as unhandled.
      pending.catch(() => {
        const drop = () => {
          cache.delete(key);
          failed.delete(key);
          rejected.delete(drop);
        };
        failed.set(key, drop);
        rejected.add(drop);
      });
    }
    return pending;
  };
  return Object.assign(read, { retry: (key: K) => failed.get(key)?.() });
}

/** `retryableLoad` of one chunk per locale: zh-TW, and English for any other locale. */
export function retryableLocaleLoad<T>(load: (locale: "zh-TW" | "en") => Promise<T>): RetryableLoad<T, string> {
  const cached = retryableLoad(load);
  const keyOf = (locale: string) => (locale === "zh-TW" ? "zh-TW" : "en");
  return Object.assign((locale: string) => cached(keyOf(locale)), { retry: (locale: string) => cached.retry(keyOf(locale)) });
}

/**
 * Gives every rejected `retryableLazy` and `retryableLoad` a new load at its next render or call.
 * Call it only from a retry's event handler: renewing while React renders or handles the error
 * would import without end.
 */
export function renewFailedLoads(): void {
  for (const renew of rejected) renew();
  rejected.clear();
  renewals += 1;
  for (const listener of renewalListeners) listener();
}

/** How often failed loads were renewed: a new number tells a failed part to mount again (`LoadBoundary`). */
export function failedLoadRenewals(): number {
  return renewals;
}

export function subscribeFailedLoadRenewals(listener: () => void): () => void {
  renewalListeners.add(listener);
  return () => { renewalListeners.delete(listener); };
}

/**
 * A lazy component whose code `preload` can fetch ahead: once in, it renders without a fallback.
 * A failed preload is dropped, so the next one (or a retry's render) loads again.
 */
export function preloadableLazy<P extends object>(load: () => Promise<ComponentType<P>>) {
  type Loaded = { default: ComponentType<P> };
  let loaded: Loaded | null = null;
  let pending: Promise<Loaded> | null = null;
  const preload = (): Promise<Loaded> => {
    if (!pending) {
      pending = load().then((component) => (loaded = { default: component }));
      pending.catch(() => { pending = null; });
    }
    return pending;
  };
  const Lazy = retryableLazy<ComponentType<P>>(() => {
    if (!loaded) return preload();
    const ready = loaded;
    // Answers at once, so React renders the component without suspending.
    return { then: (resolve: (value: Loaded) => void) => resolve(ready) } as unknown as Promise<Loaded>;
  });
  return { Component: Lazy, preload };
}
