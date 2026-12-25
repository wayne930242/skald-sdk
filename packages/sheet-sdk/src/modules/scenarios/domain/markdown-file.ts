/**
 * One Markdown file of a scenario package as the compiler reads it: YAML frontmatter through a
 * schema, then the body through the guarded Markdown parser. Shared by the chapter, card and
 * mystery readers, so each reports problems the same way.
 */
import type { Root } from "mdast";
import type { z } from "zod";
import type { ScenarioIssueCode } from "./document";
import { parseMarkdownGuarded, type MarkdownBudget, type MarkdownContext } from "./markdown";
import { splitFrontmatter } from "./source";

export type Report = (code: ScenarioIssueCode, path: string, line?: number, detail?: string, severity?: "error" | "warning") => void;

export const firstIssue = (error: z.ZodError) => error.issues[0]?.path.join(".") || error.issues[0]?.message || "invalid";

/** One `.md` file: frontmatter through `schema`, then its body through `convert`. */
export function readMarkdown<T>(
  file: { path: string; text: string },
  schema: z.ZodType<T>,
  mode: MarkdownContext["mode"],
  report: Report,
  budget: MarkdownBudget,
): { data: T; context: MarkdownContext; root: Root } | null {
  const split = splitFrontmatter(file.text);
  if (!split.ok) {
    report(split.code, file.path, split.line, split.detail);
    return null;
  }
  const parsed = schema.safeParse(split.value.data);
  if (!parsed.success) {
    report("frontmatter-invalid", file.path, 1, firstIssue(parsed.error));
    return null;
  }
  const context: MarkdownContext = {
    path: file.path,
    lineOffset: split.value.bodyLineOffset,
    mode,
    refs: [],
    report: (code, line, detail, severity) => report(code, file.path, line, detail, severity),
  };
  const root = parseMarkdownGuarded(split.value.body, context, budget);
  return root ? { data: parsed.data, context, root } : null;
}

/** Runs one file's conversion; a thrown error becomes an issue on that file instead of escaping. */
export function guarded<T>(path: string, report: Report, run: () => T): T | null {
  try {
    return run();
  } catch {
    report("parse-failed", path);
    return null;
  }
}
