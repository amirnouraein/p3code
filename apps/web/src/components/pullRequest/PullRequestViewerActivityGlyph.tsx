import type { PullRequestViewerActivity } from "@t3tools/contracts/pullRequestViewerActivity";
import { HourglassIcon, MessageCircleMoreIcon } from "lucide-react";
import { msg, useMessages } from "gt-react";

import { cn } from "~/lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const VIEWER_ACTIVITY_PRESENTATION = {
  "new-activity": {
    Icon: MessageCircleMoreIcon,
    label: msg("New comments or commits since your last comment"),
    toneClassName: "text-info-foreground",
  },
  "awaiting-reply": {
    Icon: HourglassIcon,
    label: msg("Your comment is the latest"),
    toneClassName: "text-muted-foreground/60",
  },
} as const;

/** Whether a pull request needs the viewer again since they last commented. */
export function PullRequestViewerActivityGlyph({
  activity,
}: {
  activity: PullRequestViewerActivity;
}) {
  const m = useMessages();
  const presentation = VIEWER_ACTIVITY_PRESENTATION[activity];
  return (
    <SharedTooltipTrigger
      render={<span className="inline-flex shrink-0" />}
      label={m(presentation.label)}
    >
      <presentation.Icon aria-hidden className={cn("size-3.5", presentation.toneClassName)} />
      <span className="sr-only">{m(presentation.label)}</span>
    </SharedTooltipTrigger>
  );
}
