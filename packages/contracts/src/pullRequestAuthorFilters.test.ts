import { describe, expect, it } from "@effect/vitest";

import {
  matchesPullRequestAuthorFilters,
  pullRequestHostFilters,
  pullRequestNarrowingAuthor,
} from "./pullRequestAuthorFilters.ts";

describe("matchesPullRequestAuthorFilters", () => {
  it.each([
    ["any picked author", "Octocat", { authors: ["me", "octocat"] }, true],
    ["me as the viewer", "bilal", { authors: ["me", "octocat"] }, true],
    ["no picked author", "ana", { authors: ["me", "octocat"] }, false],
    [
      "a typed author on top of the picked ones",
      "octocat",
      { author: "ana", authors: ["octocat"] },
      false,
    ],
    ["a saved single author", "ana", { author: "ana" }, true],
    ["no filter", "ana", {}, true],
    ["a row without an author", null, { authors: ["ana"] }, false],
  ])("matches %s", (_name, login, filters, expected) => {
    expect(matchesPullRequestAuthorFilters(login, filters, "bilal")).toBe(expected);
  });

  it("narrows a host query to a typed author or a single picked one", () => {
    expect(pullRequestNarrowingAuthor({ author: "ana", authors: ["a", "b"] })).toBe("ana");
    expect(pullRequestNarrowingAuthor({ authors: ["octocat"] })).toBe("octocat");
    expect(pullRequestNarrowingAuthor({ authors: ["a", "b"] })).toBeUndefined();
    expect(pullRequestHostFilters({ authors: ["octocat"] })).toEqual({
      author: "octocat",
      authors: ["octocat"],
    });
    expect(pullRequestHostFilters({ authors: ["a", "b"] })).toEqual({ authors: ["a", "b"] });
  });
});
