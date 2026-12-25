import { localJson } from "../../../lib/local-request";
import { buildPackFolder } from "../../../lib/pack-folders";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const asked = await localJson(request);
  if (asked instanceof Response) return asked;
  if (!("dir" in asked) || typeof asked.dir !== "string") return new Response(null, { status: 400 });
  try {
    const built = await buildPackFolder(asked.dir, "seen" in asked && typeof asked.seen === "string" ? asked.seen : null);
    if (built === undefined) return new Response(null, { status: 404 });
    return built ? Response.json(built, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 204 });
  } catch {
    // A file went away between the list and the read; the page asks again.
    return new Response(null, { status: 503 });
  }
}
