type Immutable<T> = T extends object ? { readonly [K in keyof T]: Immutable<T[K]> } : T;

/** Only call on a freshly parsed JSON record, never freeze caller-owned objects. */
export function freezeParsed<T>(value: T): Immutable<T> {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeParsed(child);
    Object.freeze(value);
  }
  return value as Immutable<T>;
}
export type { Immutable };
