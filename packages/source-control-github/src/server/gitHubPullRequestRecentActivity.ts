import type { PullRequestRecentActivity } from "@t3tools/contracts/pullRequestViewerActivity";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { PullRequestRowActivity } from "./pullRequestRowActivity.graphql.ts";

const decodeRowActivity = Schema.decodeUnknownExit(PullRequestRowActivity);

/** A listing row's recent comments, reviews and commits; absent when the row does not carry them. */
export function gitHubPullRequestRecentActivity(
  entry: unknown,
): ReadonlyArray<PullRequestRecentActivity> | undefined {
  const decoded = decodeRowActivity(entry);
  if (!Exit.isSuccess(decoded) || decoded.value.timelineItems === undefined) return undefined;
  return (decoded.value.timelineItems.nodes ?? []).flatMap(
    (node): ReadonlyArray<PullRequestRecentActivity> => {
      if (node === null) return [];
      if (node.__typename === "PullRequestCommit") {
        const login = node.commit.author?.user?.login ?? null;
        return [{ kind: "commit", at: node.commit.committedDate, login, isBot: false }];
      }
      const at =
        node.__typename === "IssueComment"
          ? node.createdAt
          : node.__typename === "PullRequestReview"
            ? node.submittedAt
            : null;
      if (at === null || !("author" in node)) return [];
      const author = node.author;
      return [
        {
          kind: "comment",
          at,
          login: author?.login ?? null,
          isBot: author?.__typename === "Bot" || (author?.login.endsWith("[bot]") ?? false),
        },
      ];
    },
  );
}
