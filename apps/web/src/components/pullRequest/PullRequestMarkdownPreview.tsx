import type { CodeViewItem, DiffLineAnnotation, FileDiffMetadata } from "@pierre/diffs";
import type { CodeViewAnnotationArgs, CodeViewDiffItem } from "@pierre/diffs/react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PullRequestRef } from "@t3tools/contracts/pullRequest";
import { resolvePathLinkTarget } from "@t3tools/shared/fileLinks";
import { useGT } from "gt-react";
import { CodeIcon, EyeIcon, MessageSquarePlusIcon } from "lucide-react";
import { Suspense, use, useState, type ReactNode } from "react";

import { fnv1a32, resolveFileDiffPath, resolveFileDiffPreviousPath } from "~/lib/diffRendering";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { pullRequestEnvironment } from "~/state/pullRequests";
import { useAtomCommand } from "~/state/use-atom-command";
import ChatMarkdown from "../ChatMarkdown";
import { isMarkdownPreviewFile } from "../files/filePreviewMode";
import { RenderErrorBoundary } from "../RenderErrorBoundary";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { isLineInFileDiff } from "./pullRequestDiff.logic";
import {
  markdownPreviewBlockForLine,
  markdownPreviewCommentRange,
  splitMarkdownPreviewBlocks,
} from "./pullRequestMarkdownPreview.logic";

/** A Markdown file shown rendered, carrying the annotations its diff rows would have held. */
export interface MarkdownPreviewGroup<Annotation> {
  readonly path: string;
  /** The file's diff with its rows, which comments anchor to. */
  readonly fileDiff: FileDiffMetadata;
  readonly contents: Promise<string>;
  readonly annotations: ReadonlyArray<Annotation>;
}

type PreviewMetadata = {
  readonly markdownPreview?: MarkdownPreviewGroup<DiffLineAnnotation<PreviewMetadata>> | undefined;
};

const NO_PATHS: ReadonlySet<string> = new Set();

// The rendered file replaces the rows, the way an image's preview does.
function withoutDiffRows(fileDiff: FileDiffMetadata): FileDiffMetadata {
  return {
    ...fileDiff,
    hunks: [],
    splitLineCount: 0,
    unifiedLineCount: 0,
    isPartial: true,
    additionLines: [],
    deletionLines: [],
    additionCharacterCount: 0,
    deletionCharacterCount: 0,
  };
}

const canPreview = (fileDiff: FileDiffMetadata) =>
  fileDiff.type !== "deleted" && isMarkdownPreviewFile(resolveFileDiffPath(fileDiff));

/**
 * The Code tab's Markdown previews: which files show rendered, the header toggle, and the
 * annotation row that renders a file with its review comments under the blocks they point to.
 */
export function usePullRequestMarkdownPreviews(input: {
  /** Picking another pull request or commit turns every preview off. */
  readonly scope: string;
  /** One read per file and revision, kept across virtualized remounts of the preview row. */
  readonly revision: string;
  readonly environmentId: EnvironmentId;
  readonly reference: PullRequestRef;
  readonly commit: string | null;
}) {
  const gt = useGT();
  const getDiffFileContents = useAtomCommand(pullRequestEnvironment.diffFileContents);
  const [shown, setShown] = useState({ scope: input.scope, paths: NO_PATHS });
  const [contentsByKey] = useState(() => new Map<string, Promise<string>>());
  const paths = shown.scope === input.scope ? shown.paths : NO_PATHS;
  const previewing = (fileDiff: FileDiffMetadata) =>
    canPreview(fileDiff) && paths.has(resolveFileDiffPath(fileDiff));

  const contents = (fileDiff: FileDiffMetadata, path: string) => {
    const key = `${input.revision}:${path}`;
    const cached = contentsByKey.get(key);
    if (cached !== undefined) return cached;
    const read = getDiffFileContents({
      environmentId: input.environmentId,
      input: {
        ...input.reference,
        ...(input.commit === null ? {} : { commit: input.commit }),
        changeType: fileDiff.type,
        oldPath: resolveFileDiffPreviousPath(fileDiff),
        newPath: path,
      },
    }).then((result) => {
      if (result._tag === "Success") return result.value.newContents;
      // A later remount of the preview retries instead of keeping the failure.
      contentsByKey.delete(key);
      throw squashAtomCommandFailure(result);
    });
    contentsByKey.set(key, read);
    return read;
  };

  return {
    /** A file header's metadata, led by a switch between a Markdown file's diff and rendering. */
    header: <M,>(item: CodeViewItem<M>, metadata: ReactNode): ReactNode => {
      if (item.type !== "diff" || !canPreview(item.fileDiff)) return metadata;
      const path = resolveFileDiffPath(item.fileDiff);
      const on = paths.has(path);
      const label = on ? gt`Show diff` : gt`Preview Markdown`;
      return (
        <span className="flex items-center gap-3">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-micro"
                  variant="ghost-muted"
                  aria-label={label}
                  aria-pressed={on}
                  onClick={(event) => {
                    event.stopPropagation();
                    const next = new Set(paths);
                    if (!next.delete(path)) next.add(path);
                    setShown({ scope: input.scope, paths: next });
                  }}
                />
              }
            >
              {on ? <CodeIcon /> : <EyeIcon />}
            </TooltipTrigger>
            <TooltipPopup side="bottom">{label}</TooltipPopup>
          </Tooltip>
          {metadata}
        </span>
      );
    },

    /**
     * Items with each previewed file's rows swapped for `row`, an annotation at line 0 that
     * holds the file's rendering.
     */
    items: <M extends PreviewMetadata>(
      items: ReadonlyArray<CodeViewDiffItem<M>>,
      row: (preview: MarkdownPreviewGroup<DiffLineAnnotation<M>>) => DiffLineAnnotation<M>,
    ): CodeViewDiffItem<M>[] =>
      items.map((item) => {
        if (!previewing(item.fileDiff)) return item;
        const path = resolveFileDiffPath(item.fileDiff);
        const annotation = row({
          path,
          fileDiff: item.fileDiff,
          contents: contents(item.fileDiff, path),
          annotations: item.annotations ?? [],
        });
        return {
          ...item,
          fileDiff: withoutDiffRows(item.fileDiff),
          annotations: [annotation],
          version: fnv1a32(`markdown-preview:${input.revision}:${item.version ?? ""}`),
        };
      }),

    /** Renders a preview row, and every other row with `render`. */
    renderAnnotation:
      <M extends PreviewMetadata>(
        render: (...args: CodeViewAnnotationArgs<M>) => ReactNode,
        options: {
          readonly cwd: string;
          readonly repository: string;
          /** Whether the viewer can start a comment now. */
          readonly commentable: boolean;
          readonly onComment: (
            range: { readonly start: number; readonly end: number; readonly side: "additions" },
            item: CodeViewItem<M>,
          ) => void;
        },
      ) =>
      (...args: CodeViewAnnotationArgs<M>): ReactNode => {
        const [annotation, , item] = args;
        const preview = (annotation.metadata as PreviewMetadata | undefined)?.markdownPreview as
          | MarkdownPreviewGroup<DiffLineAnnotation<M>>
          | undefined;
        if (preview === undefined || item.type !== "diff") return render(...args);
        const fileDiff = preview.fileDiff;
        return (
          <PullRequestMarkdownPreview
            contents={preview.contents}
            path={preview.path}
            cwd={options.cwd}
            environmentId={input.environmentId}
            repository={options.repository}
            annotations={preview.annotations.map((inner) => ({
              key: `${inner.side}:${inner.lineNumber}`,
              side: inner.side,
              line: inner.lineNumber,
              content: render(inner, fileDiff, item),
            }))}
            {...(options.commentable
              ? { inDiff: (line: number) => isLineInFileDiff(fileDiff, "right", line) }
              : {})}
            onComment={(range) => options.onComment({ ...range, side: "additions" }, item)}
          />
        );
      },
  };
}

interface MarkdownPreviewAnnotation {
  readonly key: string;
  readonly side: "additions" | "deletions";
  readonly line: number;
  readonly content: ReactNode;
}

interface MarkdownPreviewProps {
  readonly contents: Promise<string>;
  readonly path: string;
  readonly cwd: string;
  readonly environmentId: EnvironmentId;
  readonly repository: string;
  readonly annotations: ReadonlyArray<MarkdownPreviewAnnotation>;
  /** Absent when this viewer cannot start a comment here. */
  readonly inDiff?: ((line: number) => boolean) | undefined;
  readonly onComment: (range: { readonly start: number; readonly end: number }) => void;
}

function PullRequestMarkdownPreview(props: MarkdownPreviewProps) {
  const gt = useGT();
  return (
    <RenderErrorBoundary
      resetKeys={[props.contents]}
      fallback={
        <p className="px-6 py-5 text-xs text-muted-foreground">
          {gt`The preview could not be loaded.`}
        </p>
      }
    >
      <Suspense
        fallback={
          <p className="px-6 py-5 text-xs text-muted-foreground">{gt`Loading preview...`}</p>
        }
      >
        <MarkdownPreviewBody {...props} />
      </Suspense>
    </RenderErrorBoundary>
  );
}

// Each block renders in its own ChatMarkdown, whose edge margins are cut, so blocks space here.
const HEADING_START = /^ {0,3}#{1,6}(?:[ \t]|$)/;

function MarkdownPreviewBody(props: MarkdownPreviewProps) {
  const gt = useGT();
  const text = use(props.contents);
  const { blocks, definitions } = splitMarkdownPreviewBlocks(text);
  const leading: ReactNode[] = [];
  const byBlock = new Map<number, ReactNode[]>();
  for (const annotation of props.annotations) {
    const block =
      annotation.side === "additions" ? markdownPreviewBlockForLine(blocks, annotation.line) : null;
    const content = <div key={annotation.key}>{annotation.content}</div>;
    if (block === null) leading.push(content);
    else byBlock.set(block.start, [...(byBlock.get(block.start) ?? []), content]);
  }
  const lastSeparator = props.path.lastIndexOf("/");
  const directory = lastSeparator === -1 ? "" : props.path.slice(0, lastSeparator);
  const imageBaseDir = directory === "" ? props.cwd : resolvePathLinkTarget(directory, props.cwd);

  return (
    <div className="font-sans">
      {leading.length > 0 ? <div className="px-3">{leading}</div> : null}
      <div className="mx-auto max-w-4xl py-5 pr-6 pl-12">
        {blocks.map((block) => {
          const range = props.inDiff ? markdownPreviewCommentRange(block, props.inDiff) : null;
          return (
            <div
              key={`${block.start}:${block.end}`}
              className={
                HEADING_START.test(block.source.trimStart())
                  ? "group/md-block relative mt-5 first:mt-0"
                  : "group/md-block relative mt-[0.65rem] first:mt-0"
              }
            >
              <ChatMarkdown
                text={definitions === "" ? block.source : `${block.source}\n\n${definitions}\n`}
                cwd={props.cwd}
                imageBaseDir={imageBaseDir}
                environmentId={props.environmentId}
                sourceControlContent
                sourceControlMediaRepository={props.repository}
              />
              {range === null ? null : (
                <span className="absolute top-0 -left-9 opacity-0 transition-opacity group-hover/md-block:opacity-100 has-focus-visible:opacity-100">
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant="outline"
                          aria-label={gt`Comment on this block`}
                          onClick={() => props.onComment(range)}
                        />
                      }
                    >
                      <MessageSquarePlusIcon />
                    </TooltipTrigger>
                    <TooltipPopup side="left">{gt`Comment on this block`}</TooltipPopup>
                  </Tooltip>
                </span>
              )}
              {byBlock.get(block.start)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
