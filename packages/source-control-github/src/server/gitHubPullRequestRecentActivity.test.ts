import { describe, expect, it } from "@effect/vitest";

import { gitHubPullRequestRecentActivity } from "./gitHubPullRequestRecentActivity.ts";

describe("gitHubPullRequestRecentActivity", () => {
  it("reads comments, reviews and commits, marking bots", () => {
    expect(
      gitHubPullRequestRecentActivity({
        timelineItems: {
          nodes: [
            {
              __typename: "IssueComment",
              createdAt: "2026-01-01T00:00:00Z",
              author: { __typename: "User", login: "ana" },
            },
            {
              __typename: "IssueComment",
              createdAt: "2026-01-02T00:00:00Z",
              author: { __typename: "User", login: "renovate[bot]" },
            },
            {
              __typename: "PullRequestReview",
              submittedAt: "2026-01-03T00:00:00Z",
              author: { __typename: "Bot", login: "copilot" },
            },
            // A pending review has not been submitted.
            {
              __typename: "PullRequestReview",
              submittedAt: null,
              author: { __typename: "User", login: "bo" },
            },
            {
              __typename: "PullRequestCommit",
              commit: { committedDate: "2026-01-04T00:00:00Z", author: { user: null } },
            },
            null,
          ],
        },
      }),
    ).toEqual([
      { kind: "comment", at: "2026-01-01T00:00:00Z", login: "ana", isBot: false },
      { kind: "comment", at: "2026-01-02T00:00:00Z", login: "renovate[bot]", isBot: true },
      { kind: "comment", at: "2026-01-03T00:00:00Z", login: "copilot", isBot: true },
      { kind: "commit", at: "2026-01-04T00:00:00Z", login: null, isBot: false },
    ]);
  });

  it("leaves a row without the timeline unknown", () => {
    expect(gitHubPullRequestRecentActivity({ number: 1 })).toBeUndefined();
  });
});
