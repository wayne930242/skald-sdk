const POLL_MS = 1000;

/** What the page can say of the folder it follows: its name is a message of `previewer.scenario`. */
export type FolderLink = "watching" | "gone" | "disconnected";

/** Asks `url` for a folder each second and passes on what it says when a file has changed. Returns the end of it. */
export function followFolder<News extends { state: string }>(
  url: string, dir: string, onNews: (news: News) => Promise<void>, onLink: (link: FolderLink) => void,
) {
  let ended = false;
  let seen: string | null = null;
  let timer: ReturnType<typeof setTimeout>;
  const ask = async () => {
    try {
      const response = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dir, seen }),
      });
      if (response.status === 200) {
        const news = await response.json() as News;
        await onNews(news);
        seen = news.state;
      }
      if (!ended) onLink(response.ok ? "watching" : response.status === 404 ? "gone" : "disconnected");
    } catch {
      if (!ended) onLink("disconnected");
    }
    if (!ended) timer = setTimeout(ask, POLL_MS);
  };
  void ask();
  return () => {
    ended = true;
    clearTimeout(timer);
  };
}
