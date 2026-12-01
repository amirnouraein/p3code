import { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { splitsSurrogatePair } from "@t3tools/shared/assistantCitations";
import { createFileRoute } from "@tanstack/react-router";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { type PullRequestListSort } from "../components/pullRequest/pullRequestListPreferences";
import { SORT_OPTIONS } from "../components/pullRequest/pullRequestListOptions";
import { type PullRequestsSearch } from "../components/pullRequest/usePullRequestListView";

const MAX_SEARCH_LABEL_CANDIDATES = 100;
const decodeEnvironmentId = Schema.decodeUnknownOption(EnvironmentId);
const decodeProjectId = Schema.decodeUnknownOption(ProjectId);

function sliceSearchText(value: string) {
  return value.slice(0, splitsSurrogatePair(value, 200) ? 199 : 200);
}

function searchString(value: unknown, maxLength: number) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

function pullRequestSearchValues(raw: unknown, limit: number): ReadonlyArray<string> | undefined {
  const values = (Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : []).slice(
    0,
    MAX_SEARCH_LABEL_CANDIDATES,
  );
  const labels: Array<string> = [];
  const seen = new Set<string>();
  for (const rawValue of values) {
    if (typeof rawValue !== "string") continue;
    const value = sliceSearchText(rawValue.trim());
    const key = value.toLowerCase();
    if (value.length === 0 || seen.has(key)) continue;
    labels.push(value);
    seen.add(key);
    if (labels.length === limit) break;
  }
  return labels.length === 0 ? undefined : labels;
}

export const Route = createFileRoute("/_chat/pull-requests")({
  // Include every optional key as explicit undefined when invalid so raw parent search values do
  // not survive the router's search merge.
  validateSearch: (raw: Record<string, unknown>): PullRequestsSearch => ({
    selectedUrl: searchString(raw.selectedUrl, 4096),
    involvement:
      raw.involvement === "reviewing" || raw.involvement === "authored" ? raw.involvement : "all",
    state:
      raw.state === "closed" || raw.state === "merged" || raw.state === "all" ? raw.state : "open",
    sort: SORT_OPTIONS.some((option) => option.value === raw.sort)
      ? (raw.sort as PullRequestListSort)
      : undefined,
    repository: searchString(raw.repository, 200),
    number:
      typeof raw.number === "number" && Number.isInteger(raw.number) && raw.number > 0
        ? raw.number
        : undefined,
    projectId: Option.getOrUndefined(decodeProjectId(raw.projectId)),
    projects: pullRequestSearchValues(raw.projects, 50),
    environmentId: Option.getOrUndefined(decodeEnvironmentId(raw.environmentId)),
    host: searchString(raw.host, 200),
    selectedProjectId: Option.getOrUndefined(decodeProjectId(raw.selectedProjectId)),
    selectedHost: searchString(raw.selectedHost, 200),
    selectedEnvironmentId: Option.getOrUndefined(decodeEnvironmentId(raw.selectedEnvironmentId)),
    q: typeof raw.q === "string" && raw.q ? sliceSearchText(raw.q) : undefined,
    draft: raw.draft === "only" || raw.draft === "hide" ? raw.draft : undefined,
    review:
      raw.review === "approved" ||
      raw.review === "changes-requested" ||
      raw.review === "review-required" ||
      raw.review === "none"
        ? raw.review
        : undefined,
    checks: raw.checks === "passing" || raw.checks === "failing" ? raw.checks : undefined,
    // `author` is the parameter links used before several authors could be picked.
    authors: pullRequestSearchValues(raw.authors ?? raw.author, 10),
    labels: pullRequestSearchValues(raw.labels, 10),
  }),
});
