import { describe, expect, it, vi } from "vitest";
import { normalizeRollInput, validateDiceExpression } from "@skald/dice";
import { createDiceComposer, reduceDiceComposer, INITIAL_DICE_COMPOSER, type DiceComposerEvent } from "./dice-composer";
import { formatFormula, parseFormula, supportsEdge } from "./dice-formula-draft";

const isRollableNotation = (notation: string) => validateDiceExpression(normalizeRollInput(notation)).valid;
const run = (...events: DiceComposerEvent[]) => events.reduce(reduceDiceComposer, INITIAL_DICE_COMPOSER);

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("formula draft", () => {
  it.each([
    ["4dF", "4dF"],
    ["4df + 2", "4dF+2"],
    ["d20+3", "1d20+3"],
    ["1d%", "1d100"],
    ["2d20kh1+5", "2d20kh1+5"],
    ["3d6kl2", "3d6kl2"],
    ["1d6+1d6-1", "2d6-1"],
  ])("reads %s as the calculator would write it (%s)", (text, notation) => {
    const draft = parseFormula(text);
    expect(draft).not.toBeNull();
    expect(formatFormula(draft!)).toBe(notation);
  });

  it.each(["{{@str}}+1d20", "3d6!", "2d20kh2", "1d7", "-1d6", "4dF 2"])("leaves %s as text", (text) => {
    expect(parseFormula(text)).toBeNull();
  });

  it("offers advantage only where the system declares both kept forms", () => {
    const dnd = ["1d20", "2d20kh1", "2d20kl1"];
    expect(supportsEdge(parseFormula("1d20+5")!, dnd)).toBe(true);
    expect(supportsEdge(parseFormula("2d20")!, dnd)).toBe(false);
    expect(supportsEdge(parseFormula("4dF")!, ["4dF"])).toBe(false);
    expect(supportsEdge(parseFormula("2d6")!, ["2d6", "3d6kh2", "3d6kl2"])).toBe(true);
    expect(supportsEdge(parseFormula("1d20+1d4")!, dnd)).toBe(false);
  });
});

describe("dice composer: select versus add", () => {
  it("a quick formula replaces the whole formula and opens the calculator", () => {
    const state = run({ type: "addDie", kind: 6 }, { type: "select", formula: "4dF" });
    expect(state.open).toBe(true);
    expect(state.text).toBe("4dF");
  });

  it("a die button adds one die of that kind, and the steppers change it", () => {
    const state = run(
      { type: "select", formula: "4dF" },
      { type: "addDie", kind: "F" },
      { type: "stepCount", delta: -2 },
      { type: "stepModifier", delta: 1 },
      { type: "stepModifier", delta: 1 },
    );
    expect(formatFormula(state.draft!)).toBe("3dF+2");
    expect(state.text).toBe("3dF + 2");
  });

  it("a second kind of die joins the formula and becomes the one the count stepper changes", () => {
    const state = run({ type: "select", formula: "1d20+3" }, { type: "addDie", kind: 4 }, { type: "stepCount", delta: 1 });
    expect(formatFormula(state.draft!)).toBe("1d20+2d4+3");
  });

  it("typed text the buttons cannot read is kept as typed", () => {
    const state = run({ type: "type", text: "{{@str}}+1d20" });
    expect(state.draft).toBeNull();
    expect(state.text).toBe("{{@str}}+1d20");
    expect(run({ type: "type", text: "{{@str}}" }, { type: "stepModifier", delta: 1 }).text).toBe("{{@str}}");
  });

  it("advantage turns 1d20+5 into 2d20kh1+5 and a second die kind drops it", () => {
    const state = run({ type: "select", formula: "1d20+5" }, { type: "setEdge", edge: "advantage" });
    expect(formatFormula(state.draft!)).toBe("2d20kh1+5");
    expect(formatFormula(reduceDiceComposer(state, { type: "addDie", kind: 4 }).draft!)).toBe("1d20+1d4+5");
  });
});

describe("dice composer: one roll per confirm", () => {
  function composer() {
    const pending: ReturnType<typeof deferred>[] = [];
    const roll = vi.fn(() => {
      const next = deferred();
      pending.push(next);
      return next.promise;
    });
        const c = createDiceComposer({ isRollable: isRollableNotation });
    const composer = { ...c, confirm: (visibility: "all" | "gm") => c.confirm(visibility, roll) };
    return { roll, pending, composer };
  }

  it("rolls the current formula once and locks until that roll settles", async () => {
    const { roll, pending, composer: c } = composer();
    c.send({ type: "select", formula: "4dF" });
    c.send({ type: "stepModifier", delta: 2 });
    expect(c.confirm("all")).toBe(true);
    expect(roll).toHaveBeenCalledWith("4dF+2", "all");
    expect(c.getState().inFlight).toEqual({ notation: "4dF+2", visibility: "all" });
    pending[0].resolve();
    await pending[0].promise;
    await Promise.resolve();
    expect(c.getState().inFlight).toBeNull();
    expect(c.confirm("all")).toBe(true);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("a double tap queues one roll", () => {
    const { roll, composer: c } = composer();
    c.send({ type: "select", formula: "4dF" });
    expect(c.confirm("all")).toBe(true);
    expect(c.confirm("all")).toBe(false);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("keeps the audience chosen at confirm, whatever is picked while the dice fall", () => {
    const { roll, composer: c } = composer();
    c.send({ type: "select", formula: "2d6" });
    c.confirm("gm");
    expect(c.confirm("all")).toBe(false);
    expect(roll.mock.calls).toEqual([["2d6", "gm"]]);
    expect(c.getState().inFlight?.visibility).toBe("gm");
  });

  it("unlocks when the roll fails, so the player can try again", async () => {
    const { pending, composer: c } = composer();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    c.send({ type: "select", formula: "1d20" });
    c.confirm("all");
    pending[0].reject(new Error("offline"));
    await pending[0].promise.catch(() => {});
    await Promise.resolve();
    expect(c.getState().inFlight).toBeNull();
    error.mockRestore();
  });

  it("rolls nothing for an empty or invalid formula", () => {
    const { roll, composer: c } = composer();
    expect(c.confirm("all")).toBe(false);
    c.send({ type: "type", text: "1d" });
    expect(c.confirm("all")).toBe(false);
    expect(roll).not.toHaveBeenCalled();
  });

  it("editing during a roll changes the next roll, not the one in flight", () => {
    const { roll, composer: c } = composer();
    c.send({ type: "select", formula: "4dF" });
    c.confirm("all");
    c.send({ type: "addDie", kind: "F" });
    expect(c.getState().inFlight?.notation).toBe("4dF");
    expect(c.getState().text).toBe("5dF");
    expect(roll).toHaveBeenCalledTimes(1);
  });
});
