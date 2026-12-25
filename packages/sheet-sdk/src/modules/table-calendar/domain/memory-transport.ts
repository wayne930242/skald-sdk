import { addMinutes, setMinutes, type GameTimeCommand } from "./calendar";

/** Local SDK clock. Choosing a definition never sets a table's date. */
export function createMemoryGameClock() {
  let now: number | null = null;
  return {
    read: () => now,
    execute(command: GameTimeCommand): number {
      if (command.kind === "set") return (now = setMinutes(command.minutes));
      if (now === null) throw new RangeError("Set today before advancing");
      if (command.minutes <= 0) throw new RangeError("Advance must be positive");
      return (now = addMinutes(now, command.minutes));
    },
  };
}
