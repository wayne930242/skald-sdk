import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { clearSanFlash, showSanFlash, useSanFlash } from "../san-flash";

describe("SAN tile flash", () => {
  it("marks the tile while SAN reads the applied result, and clears for its own owner only", () => {
    const first = {};
    const second = {};
    const { result, rerender } = renderHook(({ san }) => useSanFlash("c1", san), { initialProps: { san: 65 } });
    expect(result.current).toBeNull();

    act(() => showSanFlash({ owner: first, characterId: "c1", amount: 5, after: 65 }));
    expect(result.current).toMatchObject({ amount: 5, after: 65 });

    // SAN changed by hand: the mark no longer describes it
    rerender({ san: 66 });
    expect(result.current).toBeNull();
    rerender({ san: 65 });

    act(() => showSanFlash({ owner: second, characterId: "c1", amount: 3, after: 62 }));
    act(() => clearSanFlash(first));
    rerender({ san: 62 });
    expect(result.current).toMatchObject({ amount: 3 });

    act(() => clearSanFlash(second));
    expect(result.current).toBeNull();
  });

  it("marks only the sheet of the investigator who lost SAN", () => {
    const owner = {};
    const lost = renderHook(() => useSanFlash("c1", 65));
    // another open CoC sheet whose SAN happens to read the same value
    const other = renderHook(() => useSanFlash("c2", 65));
    const unknown = renderHook(() => useSanFlash(null, 65));

    act(() => showSanFlash({ owner, characterId: "c1", amount: 5, after: 65 }));
    expect(lost.result.current).toMatchObject({ amount: 5 });
    expect(other.result.current).toBeNull();
    expect(unknown.result.current).toBeNull();
    act(() => clearSanFlash(owner));
  });
});
