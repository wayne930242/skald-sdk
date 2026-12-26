import { handoutLayout } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { saveLayout } from "../../../lib/handout-layout";
import { localJson } from "../../../lib/local-request";
import { scenarioFolder } from "../../../lib/scenario-folders";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const sent = await localJson(request);
  if (sent instanceof Response) return sent;
  const { dir, handout, was, layout } = sent as Record<string, unknown>;
  const { data } = handoutLayout.safeParse(layout);
  if (!data || typeof dir !== "string" || typeof handout !== "string" || typeof was !== "string") {
    return Response.json({ reason: "invalid" }, { status: 400 });
  }
  const folder = scenarioFolder(dir);
  if (!folder) return Response.json({ reason: "no-folder" }, { status: 404 });
  try {
    if (!saveLayout(folder, handout, was, data)) return Response.json({ reason: "changed" }, { status: 409 });
    return new Response(null, { status: 204 });
  } catch {
    return Response.json({ reason: "failed" }, { status: 500 });
  }
}
