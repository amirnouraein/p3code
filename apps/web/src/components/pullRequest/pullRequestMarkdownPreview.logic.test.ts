import { describe, expect, it } from "vite-plus/test";

import {
  markdownPreviewBlockForLine,
  markdownPreviewCommentRange,
  splitMarkdownPreviewBlocks,
} from "./pullRequestMarkdownPreview.logic";

const lines = (text: string) =>
  splitMarkdownPreviewBlocks(text).blocks.map((block) => `${block.start}-${block.end}`);

describe("splitMarkdownPreviewBlocks", () => {
  it("cuts at blank lines, keeping fences and list continuations whole", () => {
    expect(lines("# Title\n\nOne\ntwo\n\n\n- a\n\n- b\n\n```js\nx\n\ny\n```\n")).toEqual([
      "1-1",
      // A list after a blank line may continue the block before it, so they stay together.
      "3-9",
      "11-15",
    ]);
  });

  it("keeps raw HTML that runs past blank lines in one block", () => {
    expect(lines("<!-- a\n\nb -->\n\n## The `x` command\n")).toEqual(["1-3", "5-5"]);
    expect(
      lines('<div align="center">\n\n# Name\n\n<div>\n\nx\n\n</div>\n</div>\n\nAfter\n'),
    ).toEqual(["1-10", "12-12"]);
    expect(lines('<p align="center"><img src="a.png"></p>\n\nText\n')).toEqual(["1-1", "3-3"]);
  });

  it("keeps line numbers across a BOM, CRLF and frontmatter", () => {
    expect(lines("﻿a\r\n\r\nb\r\n")).toEqual(["1-1", "3-3"]);
    expect(lines("---\ntitle: x\n---\n\n# Doc\n")).toEqual(["5-5"]);
  });

  it("gathers the file's link definitions for every block", () => {
    const { blocks, definitions } = splitMarkdownPreviewBlocks(
      "[a][x]\n\n```\n[y]: not a definition\n```\n\n[x]: https://x.dev\n",
    );
    expect(blocks.map((block) => block.source)).toEqual([
      "[a][x]\n",
      "```\n[y]: not a definition\n```\n",
      "[x]: https://x.dev\n",
    ]);
    expect(definitions).toBe("[x]: https://x.dev");
  });
});

describe("markdownPreviewBlockForLine", () => {
  const blocks = [
    { start: 3, end: 4 },
    { start: 6, end: 10 },
  ];

  it.each([
    [1, null],
    [3, blocks[0]],
    [5, blocks[0]],
    [10, blocks[1]],
    [40, blocks[1]],
  ])("places line %i", (line, block) => {
    expect(markdownPreviewBlockForLine(blocks, line)).toBe(block);
  });
});

describe("markdownPreviewCommentRange", () => {
  const changed = (inDiff: ReadonlyArray<number>) => (line: number) => inDiff.includes(line);

  it.each([
    ["the whole block when it is all in the diff", [1, 2, 3, 4, 5], { start: 2, end: 4 }],
    ["the last run of diff lines", [2, 4], { start: 4, end: 4 }],
    ["a run that ends before the block does", [2, 3], { start: 2, end: 3 }],
    ["nothing when no line is in the diff", [1, 5], null],
  ])("anchors to %s", (_name, inDiff, range) => {
    expect(markdownPreviewCommentRange({ start: 2, end: 4 }, changed(inDiff))).toEqual(range);
  });
});
