// Warmth, contact status and how far an email address can be trusted:
// the fields that replace the old tags and hot/warm/cold labels.
import { cn } from "@/lib/utils";
import {
  STATUS_LABELS,
  TRUST_LABELS,
  WARMTH_LABELS,
} from "./contactProfileLabels";

const WARMTH_STYLES: Record<string, string> = {
  close:
    "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  warm: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  blind: "bg-muted text-muted-foreground",
};

const TRUST_STYLES: Record<string, string> = {
  confirmed:
    "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  unconfirmed: "bg-muted text-muted-foreground",
  guessed: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  none: "bg-muted text-muted-foreground",
};

const badge = "rounded px-1.5 py-0.5 text-xs font-normal whitespace-nowrap";

interface ContactBadgesProps {
  warmth?: string | null;
  contactStatus?: string | null;
  emailTrust?: string | null;
  className?: string;
}

// Status only shows when the person can't be emailed; otherwise warmth and trust.
export const ContactBadges = ({
  warmth,
  contactStatus,
  emailTrust,
  className,
}: ContactBadgesProps) => {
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
  return (
    <span className={cn("inline-flex gap-1", className)}>
      {warmth && (
        <span className={cn(badge, WARMTH_STYLES[warmth])}>
          {WARMTH_LABELS[warmth] ?? warmth}
        </span>
      )}
      {emailTrust && emailTrust !== "unconfirmed" && (
        <span className={cn(badge, TRUST_STYLES[emailTrust])}>
          {TRUST_LABELS[emailTrust] ?? emailTrust}
        </span>
      )}
    </span>
  );
};
