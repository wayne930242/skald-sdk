/**
 * A JSON chunk that cannot be read while `failing`, for `vi.mock` of a lazy catalog: the loader's
 * own cache and retry run, and `loads` counts the reads of it (one per import the loader makes).
 *
 *   const chunk = vi.hoisted(async () => (await import("@/testing/failing-chunk")).failingChunk());
 *   vi.mock("@/data/x.json", async (original) => (await chunk).gate(await original()));
 */
export function failingChunk() {
  const state = {
    failing: true,
    loads: 0,
    gate(actual: unknown) {
      return {
        get default() {
          state.loads += 1;
          if (state.failing) throw new Error("chunk load failed");
          return (actual as { default: unknown }).default;
        },
      };
    },
  };
  return state;
}
