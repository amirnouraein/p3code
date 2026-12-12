import { maskMarkdownFrontmatter } from "@t3tools/shared/markdownFrontmatter";

export interface MarkdownPreviewBlock {
  /** 1-based source lines; `end` is the block's last non-blank line. */
  readonly start: number;
  readonly end: number;
}

export interface MarkdownPreviewSourceBlock extends MarkdownPreviewBlock {
  readonly source: string;
}

const FENCE_PATTERN = /^ {0,3}(`{3,}(?![^`\n]*`)|~{3,})/;
const BLANK_LINE_PATTERN = /^[ \t]*$/;
// After a blank line these still continue the previous block: a list item or indented content.
const CONTINUATION_PATTERN = /^(?:[ \t]|(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$))/;
// Link and footnote definitions apply to the whole file.
const DEFINITION_PATTERN = /^ {0,3}\[[^\]\n]+\]:/;
// Raw HTML blocks that run past blank lines to their end marker, as CommonMark's types 1 to 5.
const SPANNING_HTML_BLOCKS: ReadonlyArray<readonly [open: RegExp, close: RegExp]> = [
  [/^ {0,3}<(?:script|pre|style|textarea)(?:[\s>]|$)/i, /<\/(?:script|pre|style|textarea)>/i],
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<\?/, /\?>/],
  [/^ {0,3}<![A-Za-z]/, />/],
  [/^ {0,3}<!\[CDATA\[/, /\]\]>/],
];
// A container tag such as `<div align="center">` whose content runs past blank lines.
const CONTAINER_HTML_OPEN =
  /^ {0,3}<(address|article|aside|blockquote|center|details|dialog|div|fieldset|figure|footer|form|header|main|nav|section|table)(?![\w:-])/i;

function tagDepthChange(line: string, tag: string): number {
  const opens = line.match(new RegExp(`<${tag}(?![\\w:-])`, "gi"))?.length ?? 0;
  const closes = line.match(new RegExp(`</${tag}\\s*>`, "gi"))?.length ?? 0;
  return opens - closes;
}

/**
 * Unlike chat's streaming splitter this never gives up, so a block may render slightly differently
 * alone than in the whole file. Line numbers survive a BOM and CRLF. Every block needs the file's
 * `definitions` to resolve its reference links.
 */
export function splitMarkdownPreviewBlocks(text: string): {
  readonly blocks: ReadonlyArray<MarkdownPreviewSourceBlock>;
  readonly definitions: string;
} {
  const lines = maskMarkdownFrontmatter(text.replace(/^﻿/, "").replaceAll("\r\n", "\n")).split("\n");
  const blocks: MarkdownPreviewSourceBlock[] = [];
  const definitions: string[] = [];
  let blockStart = 0;
  let lastContent = -1;
  let afterBlankLine = false;
  let fence: string | null = null;
  let htmlClose: RegExp | null = null;
  let container: { readonly tag: string; depth: number } | null = null;
  const cut = (index: number) => {
    if (lastContent >= blockStart) {
      blocks.push({
        source: lines.slice(blockStart, index).join("\n"),
        start: blockStart + 1,
        end: lastContent + 1,
      });
    }
    blockStart = index;
  };
  lines.forEach((line, index) => {
    if (fence !== null) {
      const closer = FENCE_PATTERN.exec(line)?.[1];
      if (
        closer &&
        closer[0] === fence[0] &&
        closer.length >= fence.length &&
        BLANK_LINE_PATTERN.test(line.slice(line.indexOf(closer) + closer.length))
      ) {
        fence = null;
      }
    } else if (htmlClose !== null) {
      if (htmlClose.test(line)) htmlClose = null;
    } else if (container !== null) {
      container.depth += tagDepthChange(line, container.tag);
      if (container.depth <= 0) container = null;
    } else if (BLANK_LINE_PATTERN.test(line)) {
      afterBlankLine = true;
      return;
    } else {
      if (afterBlankLine && !CONTINUATION_PATTERN.test(line)) cut(index);
      if (DEFINITION_PATTERN.test(line)) definitions.push(line);
      const opener = FENCE_PATTERN.exec(line)?.[1];
      fence = opener ?? null;
      const html = SPANNING_HTML_BLOCKS.find(([open]) => open.test(line));
      if (html && !html[1].test(line.slice(line.indexOf("<") + 2))) htmlClose = html[1];
      const tag = CONTAINER_HTML_OPEN.exec(line)?.[1];
      if (opener === undefined && tag !== undefined) {
        const depth = tagDepthChange(line, tag);
        if (depth > 0) container = { tag, depth };
      }
    }
    afterBlankLine = false;
    lastContent = index;
  });
  cut(lines.length);
  return { blocks, definitions: definitions.join("\n") };
}

/** The block a source line renders in: the last one starting at or before it. */
export function markdownPreviewBlockForLine<T extends MarkdownPreviewBlock>(
  blocks: ReadonlyArray<T>,
  line: number,
): T | null {
  let found: T | null = null;
  for (const block of blocks) {
    if (block.start > line) break;
    found = block;
  }
  return found;
}

/**
 * The lines a comment on a block anchors to: the block's last run of lines the diff shows,
 * since a review comment can only sit on a line in the diff.
 */
export function markdownPreviewCommentRange(
  block: MarkdownPreviewBlock,
  inDiff: (line: number) => boolean,
): { readonly start: number; readonly end: number } | null {
  let end = block.end;
  while (end >= block.start && !inDiff(end)) end -= 1;
  if (end < block.start) return null;
  let start = end;
  while (start > block.start && inDiff(start - 1)) start -= 1;
  return { start, end };
}
