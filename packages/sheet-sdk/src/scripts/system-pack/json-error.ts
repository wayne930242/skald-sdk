/**
 * Where a JSON text stops being JSON. `JSON.parse` names no place in every runtime, and after a missing comma
 * it asks for a bracket at a point the author has to guess.
 */
const TOKEN = /[ \t\r\n]*(?:([{}[\],:])|("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*")|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)(?![\w.+-]))/y;

type Expected = "value" | "value or ]" | "key" | "key or }" | "colon" | "next";

const WORDS: Record<Exclude<Expected, "next">, string> = {
  value: "a value", "value or ]": "a value or ]", key: 'a name in "double quotes"', "key or }": 'a name in "double quotes" or }', colon: ":",
};

/** `line 12, column 5: expected , or }`, or null when the text is JSON. */
export function jsonErrorPlace(text: string): string | null {
  const open: ("{" | "[")[] = [];
  let expected: Expected = "value";
  let end = 0;
  const failed = () => {
    // A missing comma belongs after the last token, not before the next one.
    const at = expected === "next" && open.length ? end : end + /^[ \t\r\n]*/.exec(text.slice(end))![0].length;
    const before = text.slice(0, at).split("\n");
    const wanted = expected !== "next" ? WORDS[expected] : open.length ? `, or ${open.at(-1) === "{" ? "}" : "]"}` : "the end of the file";
    return `line ${before.length}, column ${before.at(-1)!.length + 1}: expected ${wanted}`;
  };
  for (;;) {
    TOKEN.lastIndex = end;
    const token = TOKEN.exec(text);
    if (!token) return expected === "next" && !open.length && !text.slice(end).trim() ? null : failed();
    const [, mark, string] = token;
    if (expected === "next") {
      const inside = open.at(-1);
      if (mark === "," && inside) expected = inside === "{" ? "key" : "value";
      else if (mark && ((mark === "}" && inside === "{") || (mark === "]" && inside === "["))) open.pop();
      else return failed();
    } else if (expected === "colon") {
      if (mark !== ":") return failed();
      expected = "value";
    } else if ((mark === "}" && expected === "key or }") || (mark === "]" && expected === "value or ]")) {
      open.pop();
      expected = "next";
    } else if (expected === "key" || expected === "key or }") {
      if (!string) return failed();
      expected = "colon";
    } else if (mark === "{" || mark === "[") {
      open.push(mark);
      expected = mark === "{" ? "key or }" : "value or ]";
    } else if (mark) return failed();
    else expected = "next";
    end = TOKEN.lastIndex;
  }
}
