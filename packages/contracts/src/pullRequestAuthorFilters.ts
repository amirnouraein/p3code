import { type PullRequestListFilters, resolvePullRequestAuthorFilter } from "./pullRequest.ts";

type PullRequestAuthorFilters = Pick<PullRequestListFilters, "author" | "authors">;

/** A typed `author` must hold, and so must any one of the picked `authors`. */
export function matchesPullRequestAuthorFilters(
  login: string | null | undefined,
  filters: PullRequestAuthorFilters,
  viewer: string | null | undefined,
): boolean {
  const is = (author: string) =>
    login?.toLowerCase() === resolvePullRequestAuthorFilter(author, viewer).toLowerCase();
  return (
    (filters.author === undefined || is(filters.author)) &&
    (filters.authors === undefined || filters.authors.length === 0 || filters.authors.some(is))
  );
}

/** The one author a host's own query can narrow to, which most hosts accept only one of. */
export function pullRequestNarrowingAuthor(filters: PullRequestAuthorFilters): string | undefined {
  return filters.author ?? (filters.authors?.length === 1 ? filters.authors[0] : undefined);
}

/**
 * Filters as a single-author host reads them: narrowed to one author where that is exact. Rows
 * are still checked against every picked author with `matchesPullRequestAuthorFilters`.
 */
export function pullRequestHostFilters(
  filters: PullRequestListFilters | undefined,
): PullRequestListFilters | undefined {
  const author = filters === undefined ? undefined : pullRequestNarrowingAuthor(filters);
  return author === undefined || filters === undefined ? filters : { ...filters, author };
}
