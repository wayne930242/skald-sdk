import { describe, it, expect } from "vitest";
import { commentMentionPageIds, commentPlainText, splitCommentBody } from "../comment-mention-tokens";

const A = "0b100000-0000-4000-8000-00000000000a";
const B = "0B100000-0000-4000-8000-00000000000B";

describe("comment mention tokens", () => {
  it("splits a body into text and mentions, page ids in lower case", () => {
    expect(splitCommentBody(`明晚請 @[青禾](page:${A}) 帶票來 @[阿渡](page:${B})。`)).toEqual([
      { kind: "text", text: "明晚請 " },
      { kind: "mention", mention: { pageId: A, label: "青禾" } },
      { kind: "text", text: " 帶票來 " },
      { kind: "mention", mention: { pageId: B.toLowerCase(), label: "阿渡" } },
      { kind: "text", text: "。" },
    ]);
  });

  it("leaves a malformed token as text", () => {
    expect(splitCommentBody("@[青禾](page:nope) and @[](page:x)")).toEqual([
      { kind: "text", text: "@[青禾](page:nope) and @[](page:x)" },
    ]);
  });

  it("lists each mentioned page once", () => {
    expect(commentMentionPageIds(`@[a](page:${A}) @[b](page:${A}) @[c](page:${B})`)).toEqual([A, B.toLowerCase()]);
  });

  it("reads mentions as their words for a reader without links", () => {
    expect(commentPlainText(`找 @[阿渡](page:${A})`)).toBe("找 @阿渡");
  });
});
