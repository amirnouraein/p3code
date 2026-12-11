import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { describe, expect, it } from "vite-plus/test";

import { Route as PullRequestsRoute } from "../../routes/_chat.pull-requests";

function matchedSearch(url: string) {
  const root = createRootRoute();
  const chat = createRoute({ getParentRoute: () => root, id: "_chat" });
  const pullRequests = createRoute({
    getParentRoute: () => chat,
    path: "pull-requests",
    validateSearch: PullRequestsRoute.options.validateSearch,
  });
  const router = createRouter({
    routeTree: root.addChildren([chat.addChildren([pullRequests])]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  // useSearch reads matched-route search, which can differ from URL search.
  return router.matchRoutes(router.latestLocation).at(-1)?.search as
    | Record<string, unknown>
    | undefined;
}

describe("pull requests route search", () => {
  it("keeps a q that is text, including quoted digits", () => {
    expect(matchedSearch("/pull-requests?q=fix")?.q).toBe("fix");
    expect(matchedSearch("/pull-requests?q=%224089%22")?.q).toBe("4089");
  });

  it("keeps valid filters, sort, number, and ids", () => {
    expect(
      matchedSearch(
        "/pull-requests?draft=only&review=approved&checks=passing&sort=newest&number=42&selectedUrl=https%3A%2F%2Fgithub.com%2Fo%2Fr%2Fpull%2F42&projectId=proj-1&environmentId=env-1&selectedProjectId=proj-2&selectedEnvironmentId=env-2",
      ),
    ).toMatchObject({
      draft: "only",
      review: "approved",
      checks: "passing",
      sort: "newest",
      number: 42,
      selectedUrl: "https://github.com/o/r/pull/42",
      projectId: "proj-1",
      environmentId: "env-1",
      selectedProjectId: "proj-2",
      selectedEnvironmentId: "env-2",
    });
  });

  it("reads authors and projects, and a single author from older links", () => {
    expect(
      matchedSearch("/pull-requests?authors=%5B%22me%22%2C%22octocat%22%5D&projects=%5B%22a%22%5D"),
    ).toMatchObject({ authors: ["me", "octocat"], projects: ["a"] });
    expect(matchedSearch("/pull-requests?author=octocat")?.authors).toEqual(["octocat"]);
  });
});
