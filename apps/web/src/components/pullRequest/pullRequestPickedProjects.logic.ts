import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { PULL_REQUEST_LIST_PROJECT_LIMIT } from "@t3tools/contracts/pullRequest";

import { pullRequestProjectKey } from "./PullRequestListFilters";

/** Reads a `pullRequestProjectKey` back; the URL can hold anything. */
function parseProjectKey(key: string | undefined): [EnvironmentId?, ProjectId?] {
  try {
    const parsed: unknown = JSON.parse(key ?? "");
    return Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every((part) => typeof part === "string" && part.length > 0)
      ? [parsed[0] as EnvironmentId, parsed[1] as ProjectId]
      : [];
  } catch {
    return [];
  }
}

type PickableProject = { readonly id: ProjectId; readonly environmentId: EnvironmentId };

/**
 * The projects a reader picked in the Project filter. One picked project reads exactly like a
 * linked `projectId`, on the server it was picked from; several narrow the read to just them.
 * A `projectId` from a link wins over picked projects.
 */
export function pullRequestPickedProjectScope<Project extends PickableProject>(
  search: {
    readonly projectId?: ProjectId | undefined;
    readonly projects?: ReadonlyArray<string> | undefined;
  },
  projects: ReadonlyArray<Project>,
) {
  const keys = search.projectId === undefined ? (search.projects ?? []) : [];
  const [onlyEnvironmentId, onlyId] = keys.length === 1 ? parseProjectKey(keys[0]) : [];
  const pickedProjects = projects.filter((project) =>
    keys.includes(pullRequestProjectKey(project)),
  );
  // Stale keys that match nothing read everything.
  const picked = keys.length > 1 && pickedProjects.length > 0 ? pickedProjects : null;
  return {
    onlyId,
    onlyEnvironmentId,
    picked,
    queryEnvironmentIds: (environmentIds: ReadonlyArray<EnvironmentId>) =>
      picked === null
        ? undefined
        : environmentIds.filter((environmentId) =>
            picked.some((project) => project.environmentId === environmentId),
          ),
  };
}

/** Reads exactly the projects a reader picked, each on the server it was picked from. */
export function pullRequestPickedProjectQueries(
  projects: ReadonlyArray<PickableProject>,
): ReadonlyArray<{
  readonly environmentId: EnvironmentId;
  readonly projectIds: ReadonlyArray<ProjectId>;
}> {
  const byEnvironment = new Map<EnvironmentId, ProjectId[]>();
  for (const project of projects) {
    const listed = byEnvironment.get(project.environmentId);
    if (listed === undefined) byEnvironment.set(project.environmentId, [project.id]);
    else listed.push(project.id);
  }
  return [...byEnvironment].flatMap(([environmentId, projectIds]) => {
    const queries: Array<{ environmentId: EnvironmentId; projectIds: ReadonlyArray<ProjectId> }> =
      [];
    for (let offset = 0; offset < projectIds.length; offset += PULL_REQUEST_LIST_PROJECT_LIMIT) {
      queries.push({
        environmentId,
        projectIds: projectIds.slice(offset, offset + PULL_REQUEST_LIST_PROJECT_LIMIT),
      });
    }
    return queries;
  });
}
