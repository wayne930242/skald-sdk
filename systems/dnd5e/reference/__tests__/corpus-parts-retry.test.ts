import { expect, it, vi } from "vitest";
import { renewFailedLoads } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";
import { loadCorpusParts } from "../load-corpus";
import { createBuiltinSource } from "../sources";

const parts = vi.hoisted(async () => (await import("@skald/sheet-sdk/testing/failing-chunk")).failingChunk());
vi.mock("@skald/system-dnd5e/data/dnd5e-2024/corpus/parts.json", async (original) => (await parts).gate(await original()));

it("keeps a failed corpus manifest until a retry or the next resolve, then imports it again", async () => {
  const chunk = await parts;
  const source = createBuiltinSource(new Map());
  await expect(source.resolve("creature:owl", "en")).rejects.toThrow();
  const failed = loadCorpusParts();
  await expect(failed).rejects.toThrow();
  expect(loadCorpusParts()).toBe(failed);
  renewFailedLoads();
  await expect(loadCorpusParts()).rejects.toThrow();
  chunk.failing = false;
  await expect(source.resolve("creature:owl", "en")).resolves.toMatchObject({ ref: "creature:owl" });
});
