import { localJson } from "../../../lib/local-request";
import { readScenarioFolder } from "../../../lib/scenario-folders";

export const dynamic = "force-dynamic";

/** POST, because the state of a large folder does not fit in an address. */
export async function POST(request: Request) {
  const asked = await localJson(request);
  if (asked instanceof Response) return asked;
  if (!("dir" in asked) || typeof asked.dir !== "string") return new Response(null, { status: 400 });
  try {
    const folder = readScenarioFolder(asked.dir, "seen" in asked && typeof asked.seen === "string" ? asked.seen : null);
    if (folder === undefined) return new Response(null, { status: 404 });
    return folder ? Response.json(folder, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 204 });
  } catch {
    // A file went away between the list and the read; the page asks again.
    return new Response(null, { status: 503 });
  }
}
