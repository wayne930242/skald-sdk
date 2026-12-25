import { describe, expect, it } from "vitest";
import { autoPlace, clamp, keyboardStep, visibleColumns } from "./board-layout";
import { playerCards, clueCard } from "./player-preview";
import { quickCreate } from "./quick-create";
import { parseMysteryView } from "./view";
const at = "2026-01-01T00:00:00Z";
describe("case board", () => {
  it("spreads a few cards over the row, and the whole grid once a card reaches its right edge", () => {
    const at = (...xs: number[]) => xs.map((x) => ({ position: { x, y: 0 } }));
    expect(visibleColumns([])).toBe(18);
    expect(visibleColumns(at(0, 6, 12))).toBe(18);
    expect(visibleColumns(at(0, 15))).toBe(21);
    expect(visibleColumns(at(0, 18))).toBe(24);
  });
  it("keeps overlapping placements and assigns free slots in stable reading order", () => {
    const cards = ["a", "b", "c", "d"].map((key, i) => ({
      key,
      at,
      position: i < 2 ? { x: 3, y: 0 } : null,
    }));
    const result = autoPlace(cards);
    expect(autoPlace(cards.reverse())).toEqual(result);
    expect(result.map((c) => c.position)).toEqual([
      { x: 3, y: 0 },
      { x: 3, y: 0 },
      { x: 12, y: 0 },
      { x: 18, y: 0 },
    ]);
    expect(clamp({ x: 90, y: -1 })).toEqual({ x: 18, y: 0 });
    expect(keyboardStep({ x: 15, y: 2 }, "right", true)).toEqual({
      x: 18,
      y: 2,
    });
  });
  it("uses the delivered card for preview, never a hidden placeholder", () => {
    const c = {
      id: "1",
      title: "t",
      group: "clue",
      revealedAt: null,
      position: null,
    };
    expect(playerCards([c], [])).toEqual([]);
    expect(playerCards([{ ...c, revealedAt: at }], [])).toEqual([
      clueCard(c, at),
    ]);
  });
});
it("parses quick-create lines without truncating", () => {
  expect(quickCreate(" A ", " a\r\n\n b ").clues.map((c) => c.title)).toEqual([
    "a",
    "b",
  ]);
  for (const [title, lines] of [
    [" ", ""],
    ["ok", "a".repeat(201)],
    ["ok", "a\n".repeat(61)],
  ])
    expect(() => quickCreate(title, lines)).toThrow();
  expect(quickCreate("ok", "a".repeat(200)).clues).toHaveLength(1);
});
it("decodes independent Question states and rejects additional fields at any level", () => {
  const q = { id: "q", title: "?", complexity: 3, status: "solved" };
  const m = {
    id: "m",
    title: "case",
    status: "open",
    complexity: null,
    sourceOrigin: null,
    questions: [q, { ...q, id: "q2", status: "open" }],
    clues: [],
    pins: [],
    theories: [],
  };
  const v = { role: "player", mysteries: [m] };
  expect(parseMysteryView(v)).toEqual(v);
  for (const bad of [
    { ...v, hidden: 0 },
    { ...v, mysteries: [{ ...m, gmNote: null }] },
    { ...v, mysteries: [{ ...m, questions: [{ ...q, secret: 1 }] }] },
  ])
    expect(() => parseMysteryView(bad)).toThrow();
});
describe("page clues (ADR 0036)", () => {
  const base = {
    id: "m",
    title: "case",
    status: "open",
    complexity: 4,
    sourceOrigin: null,
    questions: [],
    pins: [],
    theories: [],
  };
  const teamClue = {
    id: "c1",
    title: "Torn ticket",
    group: "clue",
    revealedAt: at,
    position: null,
    pageId: "p1",
    space: "team",
    excerpt: "Punched & torn",
    imageSrc: "https://img.test/t.png",
    markedBy: "u1",
  };
  it("parses a player's page clue: its page, space, excerpt, image and marker", () => {
    const v = { role: "player", mysteries: [{ ...base, clues: [teamClue] }] };
    expect(parseMysteryView(v)).toEqual(v);
    // a player's projection carries no release state or revision
    expect(() => parseMysteryView({ ...v, mysteries: [{ ...base, clues: [{ ...teamClue, release: "all" }] }] })).toThrow();
  });
  it("parses a GM runner's GM page clue with its release state, up to 120 clues", () => {
    const gmClue = { ...teamClue, id: "c2", space: "gm", revealedAt: null, revision: 1, release: "none" };
    const many = Array.from({ length: 120 }, (_, i) => ({ ...gmClue, id: `c${i}` }));
    const v = { role: "gm", mysteries: [{ ...base, clues: many, visibility: "table", gmNote: null, revision: 1 }] };
    expect(parseMysteryView(v).mysteries[0].clues).toHaveLength(120);
    expect(() => parseMysteryView({ ...v, mysteries: [{ ...v.mysteries[0], clues: [{ ...gmClue, release: "maybe" }] }] })).toThrow();
  });
  it("counts characters as the server does: an astral title and excerpt at the limits parse", () => {
    const astral = { ...teamClue, title: "😀".repeat(100), excerpt: "🦊".repeat(160) };
    const v = { role: "player", mysteries: [{ ...base, clues: [astral] }] };
    expect(parseMysteryView(v)).toEqual(v);
    expect(() => parseMysteryView({ ...v, mysteries: [{ ...base, clues: [{ ...astral, excerpt: "🦊".repeat(161) }] }] })).toThrow();
    const text = { id: "t", title: "📜".repeat(200), detail: "🗝".repeat(1000), group: "clue", revealedAt: at, position: null };
    expect(parseMysteryView({ role: "player", mysteries: [{ ...base, title: "🔍".repeat(120), clues: [text] }] }).mysteries[0].clues).toHaveLength(1);
  });
  it("shows a page clue's excerpt and first image on its card", () => {
    const [card] = playerCards([teamClue as never], []);
    expect(card).toMatchObject({ key: "clue:c1", title: "Torn ticket", detail: "Punched & torn", imageSrc: "https://img.test/t.png", pageId: "p1", space: "team" });
  });
});
