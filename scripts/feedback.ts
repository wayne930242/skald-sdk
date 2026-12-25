/**
 * The agent's side of the previewer's chat.
 *
 *   bun run feedback wait [seconds]   prints the author's new messages; without one, waits (540 seconds by default)
 *   bun run feedback reply <text>     answers on the page
 *   bun run feedback list             prints the whole conversation
 */
import { resolve } from "node:path";
import { addFeedback, feedbackText, readFeedback, startWaiting, takeFeedback } from "../apps/previewer/lib/feedback-log";

const root = resolve(import.meta.dirname, "..");
const [command, ...rest] = process.argv.slice(2);
const seconds = rest.length ? Number(rest[0]) : 540;

if (command === "wait" && rest.length < 2 && seconds >= 0) {
  const end = Date.now() + seconds * 1000;
  const waiting = startWaiting(root);
  let fresh = takeFeedback(root);
  while (!fresh.length && Date.now() < end) {
    await Bun.sleep(500);
    if (!waiting()) {
      console.log("Another wait has taken over; this one ends.");
      process.exit();
    }
    fresh = takeFeedback(root);
  }
  console.log(fresh.length ? fresh.map(feedbackText).join("\n\n") : "No new message. Run this again to keep waiting.");
} else if (command === "reply" && rest.join(" ").trim()) {
  addFeedback(root, { from: "agent", text: rest.join(" ").trim() });
} else if (command === "list" && !rest.length) {
  for (const entry of readFeedback(root)) console.log(entry.from === "author" ? feedbackText(entry) : `[reply] ${entry.text}`);
} else {
  console.error("usage: bun run feedback wait [seconds] | reply <text> | list");
  process.exitCode = 2;
}
