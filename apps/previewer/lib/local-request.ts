/** Another site cannot read an answer, unless its own name points at this computer: only the local names are served. */
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

/** JSON sent by a page of this server. Another site's page can send a request without asking, but not as this one. */
export async function localJson(request: Request): Promise<object | Response> {
  const host = request.headers.get("host") ?? "";
  if (!LOCAL_HOST.test(host) || request.headers.get("origin") !== `http://${host}`) return new Response(null, { status: 403 });
  const sent: unknown = await request.json().catch(() => null);
  return sent && typeof sent === "object" ? sent : new Response(null, { status: 400 });
}
