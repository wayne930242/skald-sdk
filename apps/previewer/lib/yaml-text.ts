/** What both writers of `scenario.yaml` share: the author's file changes only where they add or change something. */

/** For `yaml`: one line stays one line, and text the scenario check would read as a number, such as `1_000`, is quoted. */
export const YAML_STYLE = { lineWidth: 0, indentSeq: true } as const;
export const YAML_READ = { compat: "yaml-1.1" } as const;

/** `next`, written with `\n` alone, with the line ends of `source`: a line that did not change keeps its own. */
export function withLineEnds(source: string, next: string): string {
  if (!source.includes("\r\n")) return next;
  const old = source.split("\n");
  const plain = old.map((line) => line.replace(/\r$/, ""));
  const lines = next.split("\n");
  const most = Math.min(old.length, lines.length) - 1;
  let head = 0;
  while (head < most && plain[head] === lines[head]) head++;
  let tail = 0;
  while (tail < most - head && plain[old.length - 1 - tail] === lines[lines.length - 1 - tail]) tail++;
  const end = old[0].endsWith("\r") ? "\r" : "";
  const middle = lines.slice(head, lines.length - tail).map((line, index, all) => tail || index < all.length - 1 ? line + end : line);
  return [...old.slice(0, head), ...middle, ...(tail ? old.slice(-tail) : [])].join("\n");
}
