import type { PullRequestListEntry } from "./pullRequest.ts";

/**
 * Since the viewer last commented: `new-activity` when someone else commented or reviewed or a
 * commit landed, `awaiting-reply` when nothing did. Bot comments do not count; commits do.
 */
export type PullRequestViewerActivity = NonNullable<PullRequestListEntry["viewerActivity"]>;

/** A recent comment, review or commit on a pull request, in any order. */
export interface PullRequestRecentActivity {
  readonly kind: "comment" | "commit";
  readonly at: string;
  readonly login: string | null;
  readonly isBot: boolean;
}

export function pullRequestViewerActivity(
  activity: ReadonlyArray<PullRequestRecentActivity>,
  viewer: string,
): PullRequestViewerActivity | undefined {
  const me = viewer.toLowerCase();
  const mine = (item: PullRequestRecentActivity) => item.login?.toLowerCase() === me;
  let lastComment = Number.NEGATIVE_INFINITY;
  for (const item of activity) {
    if (item.kind === "comment" && mine(item)) {
      lastComment = Math.max(lastComment, Date.parse(item.at));
    }
  }
  if (lastComment === Number.NEGATIVE_INFINITY) return undefined;
  return activity.some(
    (item) =>
      Date.parse(item.at) > lastComment && !mine(item) && (item.kind === "commit" || !item.isBot),
  )
    ? "new-activity"
    : "awaiting-reply";
}
