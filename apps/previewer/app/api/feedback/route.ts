import { join } from "node:path";
import { addFeedback, feedbackText, readFeedback, type FeedbackEntry } from "../../../lib/feedback-log";
import { localJson } from "../../../lib/local-request";

export const dynamic = "force-dynamic";

const root = () => join(process.cwd(), "../..");
const SHOWN = 200;

const LONGEST = { text: 4000, about: 300, quote: 1000, place: 200 } as const;

/** What the author says, or null when a field is not what the page sends. */
function said(value: unknown): Omit<FeedbackEntry, "id" | "at"> | null {
  if (!value || typeof value !== "object") return null;
  const given = value as Record<string, unknown>;
  const entry: Omit<FeedbackEntry, "id" | "at"> = { from: "author", text: "" };
  for (const [field, longest] of Object.entries(LONGEST) as [keyof typeof LONGEST, number][]) {
    const words = given[field];
    if (words === undefined) continue;
    if (typeof words !== "string" || words.length > longest) return null;
    entry[field] = words.trim();
  }
  if (typeof given.compiled === "boolean") entry.compiled = given.compiled;
  return entry.text ? entry : null;
}

/** `seen` is how many entries the page has. `say` adds one, for the agent and this server's output. */
export async function POST(request: Request) {
  const sent = await localJson(request);
  if (sent instanceof Response) return sent;
  if ("say" in sent && sent.say !== undefined) {
    const entry = said(sent.say);
    if (!entry) return new Response(null, { status: 400 });
    console.log(feedbackText(addFeedback(root(), entry)));
  }
  const entries = readFeedback(root());
  return "seen" in sent && entries.length === sent.seen ? new Response(null, { status: 204 })
    : Response.json({ total: entries.length, entries: entries.slice(-SHOWN) }, { headers: { "Cache-Control": "no-store" } });
}
