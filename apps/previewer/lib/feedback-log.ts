import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** What the author and their agent say to each other about the page. Kept on this computer; Git ignores the folder. */
export interface FeedbackEntry {
  id: string;
  at: string;
  from: "author" | "agent";
  text: string;
  /** What the page showed: a scenario folder, an example or a ZIP. */
  about?: string;
  compiled?: boolean;
  /** The words the author selected, and the id of the part they stand in. */
  quote?: string;
  place?: string;
}

const LOG = "feedback.jsonl";
const DELIVERED = "feedback.delivered";
const folder = (root: string) => join(root, ".skald");

export function readFeedback(root: string): FeedbackEntry[] {
  const file = join(folder(root), LOG);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").flatMap((line) => {
    try {
      return line ? [JSON.parse(line) as FeedbackEntry] : [];
    } catch {
      // The other side is in the middle of writing it.
      return [];
    }
  });
}

export function addFeedback(root: string, said: Omit<FeedbackEntry, "id" | "at">): FeedbackEntry {
  const entry = { id: randomUUID(), at: new Date().toISOString(), ...said };
  mkdirSync(folder(root), { recursive: true });
  appendFileSync(join(folder(root), LOG), `${JSON.stringify(entry)}\n`);
  return entry;
}

/** The author's messages that no agent has been given yet. Each is given once. */
export function takeFeedback(root: string): FeedbackEntry[] {
  const file = join(folder(root), DELIVERED);
  const last = existsSync(file) ? readFileSync(file, "utf8") : "";
  const entries = readFeedback(root);
  const fresh = entries.slice(entries.findIndex(({ id }) => id === last) + 1).filter(({ from }) => from === "author");
  if (fresh.length) {
    // Whole or not at all: an empty file would give everything again.
    writeFileSync(`${file}.saving`, fresh.at(-1)!.id);
    renameSync(`${file}.saving`, file);
  }
  return fresh;
}

/**
 * Makes the caller the one who waits for messages, and returns whether it still is. A command that was cut off can live
 * on; without this it would take the next message and print it to nobody.
 */
export function startWaiting(root: string): () => boolean {
  const file = join(folder(root), "feedback.waiting");
  const own = randomUUID();
  mkdirSync(folder(root), { recursive: true });
  writeFileSync(file, own);
  return () => existsSync(file) && readFileSync(file, "utf8") === own;
}

/** One message as an agent reads it, in the server's output and from `bun run feedback wait`. */
export function feedbackText({ about, compiled, place, quote, text }: FeedbackEntry): string {
  return [
    `[feedback] ${about ?? "previewer"}${compiled === undefined ? "" : compiled ? " (compiled)" : " (did not compile)"}`,
    ...(place ? [`  at: ${place}`] : []),
    ...(quote ? [`  selected: ${JSON.stringify(quote)}`] : []),
    ...text.split("\n").map((line) => `  > ${line}`),
  ].join("\n");
}
