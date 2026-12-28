import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { pullRequestListPreferences } from "./pullRequestListPreferences";
import {
  pullRequestPickedProjectQueries,
  pullRequestPickedProjectScope,
} from "./pullRequestPickedProjects.logic";
import { pullRequestProjectKey } from "./PullRequestListFilters";

const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const project = (environmentId: EnvironmentId, id: string) => ({
  environmentId,
  id: ProjectId.make(id),
});
const web = project(local, "web");
const api = project(local, "api");
const docs = project(remote, "web");
const projects = [web, api, docs];

describe("pullRequestPickedProjectScope", () => {
  it("reads one picked project like a linked one, on the server it was picked from", () => {
    const scope = pullRequestPickedProjectScope(
      { projects: [pullRequestProjectKey(docs)] },
      projects,
    );
    expect([scope.onlyEnvironmentId, scope.onlyId, scope.picked]).toEqual([remote, "web", null]);
  });

  it("narrows to several picked projects and the servers they live on", () => {
    const scope = pullRequestPickedProjectScope(
      { projects: [pullRequestProjectKey(web), pullRequestProjectKey(docs), "stale"] },
      projects,
    );
    expect(scope.picked).toEqual([web, docs]);
    expect(scope.queryEnvironmentIds([local, remote])).toEqual([local, remote]);
    expect(pullRequestPickedProjectQueries(scope.picked ?? [])).toEqual([
      { environmentId: local, projectIds: ["web"] },
      { environmentId: remote, projectIds: ["web"] },
    ]);
  });

  it("lets a linked project win and reads everything for keys that match nothing", () => {
    const linked = pullRequestPickedProjectScope(
      { projectId: api.id, projects: [pullRequestProjectKey(web), pullRequestProjectKey(docs)] },
      projects,
    );
    expect([linked.onlyId, linked.picked]).toEqual([undefined, null]);
    const stale = pullRequestPickedProjectScope({ projects: ["a", "b"] }, projects);
    expect([stale.onlyId, stale.picked, stale.queryEnvironmentIds([local])]).toEqual([
      undefined,
      null,
      undefined,
    ]);
  });
});

describe("PR list preferences saved with one author", () => {
  it("load as a list of one", () => {
    expect(
      pullRequestListPreferences({ involvement: "all", state: "open", author: "octocat" }),
    ).toEqual({ involvement: "all", state: "open", authors: ["octocat"] });
  });
});
