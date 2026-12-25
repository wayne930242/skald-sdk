import { describe, expect, it } from "vitest";
import { parseSecretRollNotice } from "../secret-roll-notice";

const row = (dice_data: unknown, message_type = "system") => ({ message_type, dice_data });

describe("parseSecretRollNotice", () => {
  it("reads who rolled and nothing else", () => {
    expect(parseSecretRollNotice(row({ type: "secret_roll", roller: "gm", name: "The Butler", total: 7 }))).toEqual({ roller: "gm" });
    expect(parseSecretRollNotice(row({ type: "secret_roll", roller: "player", name: "Alice", total: 7 }))).toEqual({ roller: "player", name: "Alice" });
  });

  it.each([
    ["no data", row(null)],
    ["a string", row("secret_roll")],
    ["another system row", row({ type: "other", roller: "gm" })],
    ["a player without a name", row({ type: "secret_roll", roller: "player" })],
    ["an unknown roller", row({ type: "secret_roll", roller: "npc", name: "The Butler" })],
    ["a text row that says so", row({ type: "secret_roll", roller: "gm" }, "text")],
    ["a roll that says so", row({ type: "secret_roll", roller: "gm" }, "dice_roll")],
  ])("is null for %s", (_name, value) => {
    expect(parseSecretRollNotice(value)).toBeNull();
  });
});
