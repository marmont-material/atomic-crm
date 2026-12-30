import { getSupabaseClient } from "../providers/supabase/supabase";
import { LEVELS, type Level } from "./levels";

type PersonLevel = { id: number; level: Level };

// Moving a brand on the engagement board. Up: the brand's warmest person moves
// to the new level. Down: everyone above the new level comes down to it.
export const peopleToChange = (
  people: PersonLevel[],
  target: Level,
): number[] => {
  if (people.length === 0) return [];
  const rank = (l: Level) => LEVELS.indexOf(l);
  const best = people.reduce((a, b) => (rank(b.level) > rank(a.level) ? b : a));
  if (rank(target) > rank(best.level)) return [best.id];
  return people.filter((p) => rank(p.level) > rank(target)).map((p) => p.id);
};

export const setPeopleLevel = async (ids: number[], level: Level) => {
  if (ids.length === 0) return;
  const changes: Record<string, unknown> = { level, level_set_by: "bradley" };
  if (level === "engaged") changes.last_reply_at = new Date().toISOString();
  const { error } = await getSupabaseClient()
    .from("contact_profiles")
    .update(changes)
    .in("contact_id", ids);
  if (error) throw new Error(error.message);
};
