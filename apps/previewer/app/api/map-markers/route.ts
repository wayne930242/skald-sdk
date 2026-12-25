import { localJson } from "../../../lib/local-request";
import { readMarkers, saveMarkers } from "../../../lib/map-markers";
import { scenarioFolder } from "../../../lib/scenario-folders";

export const dynamic = "force-dynamic";

/** Writes a map's markers into the author's `scenario.yaml`. `was` is what the page started from. */
export async function POST(request: Request) {
  const sent = await localJson(request);
  if (sent instanceof Response) return sent;
  const { dir, map, was, markers } = sent as Record<string, unknown>;
  const [before, after] = [readMarkers(was), readMarkers(markers)];
  if (typeof dir !== "string" || typeof map !== "string" || !before || !after) return Response.json({ reason: "invalid" }, { status: 400 });
  const folder = scenarioFolder(dir);
  if (!folder) return Response.json({ reason: "no-map" }, { status: 404 });
  const saved = saveMarkers(folder, map, before, after);
  return saved.ok ? new Response(null, { status: 204 }) : Response.json({ reason: saved.reason }, { status: 409 });
}
