import { LIMITS, complexity as range } from "./model";
import { command } from "./commands";

/** Why a quick-create form cannot be sent, or null when it can. */
export type QuickCreateIssue = "title" | "titleLength" | "tooManyClues" | "clueLength" | "complexity";

function clueLines(lines: string): string[] {
  return lines
    .split(/\r\n?|\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The first problem of a quick-create form, checked in the order the form shows its fields. */
export function quickCreateIssue(
  title: string,
  lines: string,
  complexity: number | null = null,
): QuickCreateIssue | null {
  const name = title.trim();
  const titles = clueLines(lines);
  if (!name) return "title";
  if ([...name].length > LIMITS.title) return "titleLength";
  if (titles.length > LIMITS.clues) return "tooManyClues";
  if (titles.some((s) => [...s].length > LIMITS.clueTitle)) return "clueLength";
  if (complexity !== null && !range.safeParse(complexity).success) return "complexity";
  return null;
}

export function quickCreate(
  title: string,
  lines: string,
  complexity: number | null = null,
) {
  if (quickCreateIssue(title, lines, complexity)) throw new Error("table_mysteries:invalid");
  return command("mystery.create", {
    title: title.trim(),
    complexity,
    clues: clueLines(lines).map((title) => ({ title, group: "clue" })),
  });
}
