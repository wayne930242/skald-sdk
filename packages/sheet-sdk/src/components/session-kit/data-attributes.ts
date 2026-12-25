/** `data-*` hooks a caller hangs on a kit component's root (test ids, e2e selectors, genre tweaks). */
export type DataAttributes = { [key: `data-${string}`]: string | number | boolean | undefined };

/** The `data-*` entries of a props object, to spread on a root element. */
export function dataAttributes(props: object): DataAttributes {
  const picked: DataAttributes = {};
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("data-")) picked[key as `data-${string}`] = value as DataAttributes[`data-${string}`];
  }
  return picked;
}
