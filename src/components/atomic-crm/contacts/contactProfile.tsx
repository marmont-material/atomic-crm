// What shows next to a contact: their relationship level, or why they
// can't be emailed (left, bounced, do not email, personal address held).
import { cn } from "@/lib/utils";
import { LevelBadge } from "../levels/LevelBadge";
import { useStaleMonths } from "../levels/useStaleMonths";
import { effectiveLevel } from "../levels/levels";
import { STATUS_LABELS } from "./contactProfileLabels";

const badge = "rounded px-1.5 py-0.5 text-xs font-normal whitespace-nowrap";

interface ContactBadgesProps {
  level?: string | null;
  lastReplyAt?: string | null;
  contactStatus?: string | null;
  className?: string;
}

export const ContactBadges = ({
  level,
  lastReplyAt,
  contactStatus,
  className,
}: ContactBadgesProps) => {
  const staleMonths = useStaleMonths();
  if (contactStatus && contactStatus !== "active") {
    return (
      <span
        className={cn(
          badge,
          "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
          className,
        )}
      >
        {STATUS_LABELS[contactStatus] ?? contactStatus}
      </span>
    );
  }
  const state = effectiveLevel(level, lastReplyAt, staleMonths);
  return (
    <LevelBadge level={state.level} stale={state.stale} className={className} />
  );
};
