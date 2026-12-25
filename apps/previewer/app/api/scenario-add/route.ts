import { localJson } from "../../../lib/local-request";
import { addEntry, addNpc, type NewNpc } from "../../../lib/scenario-add";
import { scenarioFolder } from "../../../lib/scenario-folders";

export const dynamic = "force-dynamic";

/** Adds what a form made to the author's own scenario: an entry of the import list, or an NPC. */
export async function POST(request: Request) {
  const sent = await localJson(request);
  if (sent instanceof Response) return sent;
  const { dir, entry, npc } = sent as Record<string, unknown>;
  const folder = typeof dir === "string" ? scenarioFolder(dir) : undefined;
  if (!folder) return Response.json({ reason: "no-folder" }, { status: 404 });
  const one = (value: unknown): value is object => !!value && typeof value === "object";
  const added = one(npc) ? addNpc(folder, npc as NewNpc)
    : one(entry) ? addEntry(folder, entry as Parameters<typeof addEntry>[1]) : { ok: false, reason: "invalid" } as const;
  if (added.ok) return new Response(null, { status: 204 });
  return Response.json({ reason: added.reason }, { status: added.reason === "invalid" ? 400 : 409 });
}
