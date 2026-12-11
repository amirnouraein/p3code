import { LayersIcon } from "lucide-react";
import { part, plural, useGT } from "gt-react";

import {
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
} from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  type PullRequestFilterOption,
  PullRequestFilterOptionIcon,
} from "./PullRequestListFilters";

/**
 * The Project filter as a checkbox list. `options` may lead with an "all projects" option whose
 * value is `allValue`; picking it clears the list.
 */
export function PullRequestProjectFilter({
  picked,
  options,
  allValue,
  onChange,
}: {
  /** `pullRequestProjectKey`s. */
  picked: ReadonlyArray<string>;
  options: ReadonlyArray<PullRequestFilterOption<string>>;
  allValue: string;
  onChange: (projects: ReadonlyArray<string>) => void;
}) {
  const gt = useGT();
  const label = gt({ context: "pull request filter" })`Project`;
  const projects = options.filter((option) => option.value !== allValue);
  const chosen = projects.filter((option) => picked.includes(option.value));
  const only = chosen.length === 1 ? chosen[0] : undefined;
  return (
    <MenuSub>
      <MenuSubTrigger>
        {only ? (
          <PullRequestFilterOptionIcon option={only} />
        ) : (
          <LayersIcon aria-hidden className="size-3.5" />
        )}
        <span className="flex-1">{label}</span>
        <span className="min-w-0 max-w-32 truncate text-xs text-muted-foreground">
          {picked.length === 0
            ? gt`All projects`
            : (only?.label ??
              gt`${plural(
                { count: picked.length },
                {
                  one: part`${{ count: picked.length }} selected`,
                  other: part`${{ count: picked.length }} selected`,
                },
              )}`)}
        </span>
      </MenuSubTrigger>
      <MenuSubPopup>
        {/* Base UI throws error #31, taking the page down, for a group label outside a group. */}
        <MenuGroup>
          <MenuGroupLabel>{label}</MenuGroupLabel>
          <MenuCheckboxItem checked={picked.length === 0} onCheckedChange={() => onChange([])}>
            <span className="flex min-w-0 items-center gap-2">
              <LayersIcon aria-hidden className="size-3.5" />
              <span className="min-w-0 flex-1 truncate">{gt`All projects`}</span>
            </span>
          </MenuCheckboxItem>
          {projects.map((option) => {
            const checked = picked.includes(option.value);
            // A picked project that became unavailable can still be unpicked.
            const disabled = option.unavailable !== undefined && !checked;
            const item = (
              <MenuCheckboxItem
                key={option.value}
                checked={checked}
                className={disabled ? "data-disabled:pointer-events-auto" : undefined}
                disabled={disabled}
                onCheckedChange={(next) =>
                  onChange(
                    next
                      ? [...picked, option.value]
                      : picked.filter((value) => value !== option.value),
                  )
                }
              >
                <span className="flex min-w-0 items-center gap-2">
                  <PullRequestFilterOptionIcon option={option} />
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.unavailable ? (
                    <span className="shrink-0">
                      · {gt({ context: "filter option" })`Unavailable`}
                    </span>
                  ) : null}
                </span>
              </MenuCheckboxItem>
            );
            if (!option.unavailable) return item;
            return (
              <SharedTooltipTrigger
                key={option.value}
                render={item}
                label={option.unavailable}
                disabled={false}
              />
            );
          })}
        </MenuGroup>
      </MenuSubPopup>
    </MenuSub>
  );
}
