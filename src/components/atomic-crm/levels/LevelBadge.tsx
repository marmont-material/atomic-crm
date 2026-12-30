import { useCallback, useEffect, useState } from "react";
import { History } from "lucide-react";
import { useRecordContext } from "ra-core";
import { cn } from "@/lib/utils";
import { getSupabaseClient } from "../providers/supabase/supabase";
import { useStaleMonths } from "./useStaleMonths";
import type { Contact } from "../types";
import {
  LEVELS,
  LEVEL_HINTS,
  LEVEL_LABELS,
  LEVEL_STYLES,
  effectiveLevel,
  readLevel,
  type Level,
} from "./levels";

interface LevelBadgeProps {
  level: Level;
  stale?: boolean;
  className?: string;
}

export const LevelBadge = ({ level, stale, className }: LevelBadgeProps) => (
  <span
    title={
      stale ? "Previously engaged: no reply for a while" : LEVEL_HINTS[level]
    }
    className={cn(
      "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs whitespace-nowrap",
      LEVEL_STYLES[level],
      className,
    )}
  >
    {stale && <History className="h-3 w-3" aria-label="Previously engaged" />}
    {LEVEL_LABELS[level]}
  </span>
);

// On a contact page: see and change the level with one click.
export const ContactLevelPicker = () => {
  const record = useRecordContext<Contact>();
  const staleMonths = useStaleMonths();
  const [level, setLevel] = useState<Level>("lead");
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [error, setError] = useState("");
  const contactId = Number(record?.id);

  const load = useCallback(async () => {
    if (!contactId) return;
    try {
      const { data } = await getSupabaseClient()
        .from("contact_profiles")
        .select("level,last_reply_at")
        .eq("contact_id", contactId)
        .maybeSingle();
      setLevel(readLevel(data?.level));
      setLastReply(data?.last_reply_at ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, [contactId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!contactId) return null;

  const save = async (changes: Record<string, unknown>) => {
    try {
      const { error: saveError } = await getSupabaseClient()
        .from("contact_profiles")
        .update({ ...changes, level_set_by: "bradley" })
        .eq("contact_id", contactId);
      if (saveError) throw new Error(saveError.message);
      setError("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  const state = effectiveLevel(level, lastReply, staleMonths);

  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap gap-1"
        role="group"
        aria-label="Relationship level"
      >
        {LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={level === l}
            title={LEVEL_HINTS[l]}
            onClick={() => save({ level: l })}
            className={cn(
              "rounded px-2 py-0.5 text-xs border",
              level === l
                ? LEVEL_STYLES[l] + " border-transparent"
                : "hover:bg-muted",
            )}
          >
            {LEVEL_LABELS[l]}
          </button>
        ))}
      </div>
      {state.stale && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <History className="h-3 w-3" /> Previously engaged: no reply for{" "}
          {staleMonths} months or more
        </div>
      )}
      <button
        type="button"
        className="text-xs text-sky-700 underline dark:text-sky-300"
        onClick={() =>
          save({ level: "engaged", last_reply_at: new Date().toISOString() })
        }
      >
        They replied today
      </button>
      {lastReply && (
        <div className="text-xs text-muted-foreground">
          Last reply {new Date(lastReply).toLocaleDateString("en-GB")}
        </div>
      )}
      <p aria-live="polite" className="text-xs text-red-600">
        {error}
      </p>
    </div>
  );
};
