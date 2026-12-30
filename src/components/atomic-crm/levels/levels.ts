// Bradley's four relationship levels (agreed 30 Dec). They drive campaigns,
// the engagement pipeline and Today. Engaged is per person; a brand takes the
// highest level among its people. An engaged person with no reply for the
// stale rule's months shows as "previously engaged": back in the pool.

export type Level = "blind" | "lead" | "qualified" | "engaged";

export const LEVELS: Level[] = ["blind", "lead", "qualified", "engaged"];

export const LEVEL_LABELS: Record<Level, string> = {
  blind: "Blind",
  lead: "Lead",
  qualified: "Qualified",
  engaged: "Engaged",
};

export const LEVEL_HINTS: Record<Level, string> = {
  blind: "Address from your own research or guessed",
  lead: "Known to exist, e.g. from a supplier's list. No real contact yet",
  qualified: "Real contact in the past, not since September",
  engaged: "Two-way contact now: replies, meetings",
};

export const LEVEL_STYLES: Record<Level, string> = {
  blind: "bg-muted text-muted-foreground",
  lead: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
  qualified:
    "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  engaged: "bg-sky-700 text-white",
};

export const readLevel = (value: unknown): Level =>
  LEVELS.includes(value as Level) ? (value as Level) : "lead";

export type LevelState = { level: Level; stale: boolean };

const monthsBetween = (from: Date, to: Date) =>
  (to.getFullYear() - from.getFullYear()) * 12 +
  (to.getMonth() - from.getMonth()) -
  (to.getDate() < from.getDate() ? 1 : 0);

// The level to act on today. A stale engaged person counts as qualified.
export const effectiveLevel = (
  level: unknown,
  lastReplyAt: string | null | undefined,
  staleMonths: number,
  today: Date = new Date(),
): LevelState => {
  const read = readLevel(level);
  if (read !== "engaged" || !lastReplyAt) return { level: read, stale: false };
  const stale = monthsBetween(new Date(lastReplyAt), today) >= staleMonths;
  return stale
    ? { level: "qualified", stale: true }
    : { level: read, stale: false };
};

// A brand's level is the highest among its people who can still be reached.
export const brandLevel = (people: LevelState[]): LevelState => {
  if (people.length === 0) return { level: "blind", stale: false };
  const best = Math.max(...people.map((p) => LEVELS.indexOf(p.level)));
  const level = LEVELS[best];
  return { level, stale: people.some((p) => p.stale) && level !== "engaged" };
};
