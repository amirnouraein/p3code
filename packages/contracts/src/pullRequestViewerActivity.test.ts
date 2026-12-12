import { describe, expect, it } from "@effect/vitest";

import {
  type PullRequestRecentActivity,
  pullRequestViewerActivity,
} from "./pullRequestViewerActivity.ts";

describe("pullRequestViewerActivity", () => {
  const comment = (login: string, at: string, isBot = false): PullRequestRecentActivity => ({
    kind: "comment",
    at,
    login,
    isBot,
  });
  const commit = (login: string | null, at: string): PullRequestRecentActivity => ({
    kind: "commit",
    at,
    login,
    isBot: false,
  });
  const mine = comment("Ana", "2026-01-02T00:00:00Z");

  it.each([
    ["the viewer never commented", [comment("bo", "2026-01-03T00:00:00Z")], undefined],
    [
      "nothing after the viewer's comment",
      [comment("bo", "2026-01-01T00:00:00Z"), mine],
      "awaiting-reply",
    ],
    ["only a bot after it", [mine, comment("ci", "2026-01-03T00:00:00Z", true)], "awaiting-reply"],
    [
      "only the viewer's own commit after it",
      [mine, commit("ana", "2026-01-03T00:00:00Z")],
      "awaiting-reply",
    ],
    [
      "someone else's comment after it",
      [mine, comment("bo", "2026-01-03T00:00:00Z")],
      "new-activity",
    ],
    ["a commit after it", [mine, commit(null, "2026-01-03T00:00:00Z")], "new-activity"],
  ] as const)("when %s", (_name, activity, expected) => {
    expect(pullRequestViewerActivity(activity, "ana")).toBe(expected);
  });
});
