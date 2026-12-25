import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { FatePlayContext, type FatePlayContextValue } from "./play-context";
import { useSkillName } from "./use-skill-name";

// A table's custom list started from the book keeps the book's skill ids (ADR 0031, W3) and may
// rename them: the list's name wins over the System's translation; the player's own name wins over both.

const render = (skillLabels: Record<string, string>) => renderHook(() => useSkillName(), {
  wrapper: ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="zh-TW" messages={{ skill: { athletics: "運動", physique: "體魄" } }}>
      <FatePlayContext.Provider value={{ schema: { fields: {} }, skillLabels } as unknown as FatePlayContextValue}>{children}</FatePlayContext.Provider>
    </NextIntlClientProvider>
  ),
}).result.current;

describe("a Fate skill's name", () => {
  it("is the custom list's name for a renamed book skill, else the System's translation", () => {
    const name = render({ athletics: "跑酷", "c-magic": "魔法" });
    expect(name({ id: "athletics" })).toBe("跑酷");
    expect(name({ id: "physique" })).toBe("體魄");
    expect(name({ id: "c-magic" })).toBe("魔法");
    expect(name({ id: "athletics", customName: "我的跑酷" })).toBe("我的跑酷");
  });
});
