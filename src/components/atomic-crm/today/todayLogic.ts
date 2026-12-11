// Pure logic for the daily screen: which work items show where, in what order,
// the brief's health per source, and the links that open a ready email.

export type Area = "outreach" | "must_do" | "supplier" | "later";
export type Mailbox = "marmont" | "personal" | "weichert";

export type WorkItem = {
  id: number;
  kind: string;
  area: Area;
  band: number;
  title: string;
  why_now: string | null;
  is_main_task: boolean;
  contact_id: number | null;
  company_id: number | null;
  supplier_id: number | null;
  batch_key: string | null;
  send_from: Mailbox | null;
  writer: "claude" | "bradley";
  due_on: string | null;
  draft_state: string | null;
  draft_subject: string | null;
  draft_body: string | null;
  reasoning: string | null;
  source_message_ids: number[];
  pending_instruction: string | null;
  pending_since: string | null;
  status: "open" | "done" | "skipped" | "snoozed";
  snoozed_until: string | null;
};

export type SweepRun = {
  source: string;
  started_at: string;
  finished_at: string | null;
  status: "running" | "ok" | "partial" | "failed";
};

export type Line = { key: string; items: WorkItem[] };

export type TodayView = {
  mainTask: WorkItem | null;
  supplierReplies: Line[];
  mustDo: Line[];
  supplierWork: Line[];
  outreach: Line[];
  later: Line[];
  waitingCount: number;
};

export const AREA_TITLES = {
  supplierReplies: "Suppliers: reply needed",
  mustDo: "Must do today",
  supplierWork: "Supplier work",
  outreach: "Warm-up outreach",
  later: "Later",
} as const;

export const KIND_LABELS: Record<string, string> = {
  reply: "Reply",
  chase: "Chase",
  promise: "Promise",
  first_email: "First email",
  supplier_work: "Supplier work",
  meeting_prep: "Meeting prep",
  reschedule: "Reschedule",
  review: "Review",
  prepare_document: "Document",
  other: "Other",
};

const byPriority = (a: WorkItem, b: WorkItem) =>
  a.band - b.band ||
  (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999") ||
  a.id - b.id;

// An item is on today's screen when it is open (or its snooze has run out)
// and it is not dated in the future.
export const isLive = (item: WorkItem, today: string): boolean => {
  if (item.status === "snoozed") return (item.snoozed_until ?? "") <= today;
  return item.status === "open";
};

const isDueNow = (item: WorkItem, today: string) =>
  item.due_on === null || item.due_on <= today;

// Near-identical emails (same batch key) show as one line.
export const toLines = (items: WorkItem[]): Line[] => {
  const lines: Line[] = [];
  const batches = new Map<string, Line>();
  for (const item of [...items].sort(byPriority)) {
    if (item.batch_key) {
      const existing = batches.get(item.batch_key);
      if (existing) {
        existing.items.push(item);
        continue;
      }
      const line = { key: `batch:${item.batch_key}`, items: [item] };
      batches.set(item.batch_key, line);
      lines.push(line);
    } else {
      lines.push({ key: `item:${item.id}`, items: [item] });
    }
  }
  return lines;
};

// The main task: the one Bradley (or the brief) marked for today; otherwise the
// most important substantial item in bands 1 or 2. Outreach is never the main task.
export const pickMainTask = (
  live: WorkItem[],
  today: string,
): WorkItem | null => {
  const marked = live.find((i) => i.is_main_task && isDueNow(i, today));
  if (marked) return marked;
  const substantial = new Set(["supplier_work", "prepare_document", "promise"]);
  return (
    live
      .filter(
        (i) => i.band <= 2 && substantial.has(i.kind) && isDueNow(i, today),
      )
      .sort(byPriority)[0] ?? null
  );
};

export const buildTodayView = (
  items: WorkItem[],
  today: string,
  warmupMax: number,
): TodayView => {
  const live = items.filter((i) => isLive(i, today));
  const mainTask = pickMainTask(live, today);
  const rest = live.filter((i) => i !== mainTask);
  const now = rest.filter((i) => isDueNow(i, today));
  const future = rest.filter((i) => !isDueNow(i, today));

  const supplierReplies = now.filter(
    (i) => i.area === "supplier" && i.kind === "reply",
  );
  const supplierWork = now.filter(
    (i) => i.area === "supplier" && i.kind !== "reply",
  );
  const mustDo = now.filter((i) => i.area === "must_do");
  const outreachAll = toLines(now.filter((i) => i.area === "outreach"));
  const outreach = outreachAll.slice(0, Math.max(0, warmupMax));
  const overflow = outreachAll.slice(outreach.length).flatMap((l) => l.items);
  const later = [
    ...now.filter((i) => i.area === "later"),
    ...overflow,
    ...future,
  ];

  return {
    mainTask,
    supplierReplies: toLines(supplierReplies),
    mustDo: toLines(mustDo),
    supplierWork: toLines(supplierWork),
    outreach,
    later: toLines(later),
    waitingCount: live.filter((i) => i.pending_instruction).length,
  };
};

// ---------------------------------------------------------------------------
// Brief health: last successful run per source, red after one working day.
// ---------------------------------------------------------------------------

export const HEALTH_SOURCES = [
  "marmont",
  "personal",
  "weichert_outlook",
  "carriers",
  "calendar",
];

const workingDaysBetween = (from: Date, to: Date): number => {
  let days = 0;
  const d = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
  );
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  while (d.getTime() < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) days += 1;
  }
  return days;
};

export type Health = { source: string; lastOk: string | null; stale: boolean };

export const sweepHealth = (
  runs: SweepRun[],
  now: Date,
  staleAfterWorkingDays: number,
): Health[] =>
  HEALTH_SOURCES.map((source) => {
    const last = runs
      .filter((r) => r.source === source && r.status === "ok")
      .map((r) => r.finished_at ?? r.started_at)
      .sort()
      .pop();
    return {
      source,
      lastOk: last ?? null,
      stale:
        !last ||
        workingDaysBetween(new Date(last), now) > staleAfterWorkingDays,
    };
  });

// ---------------------------------------------------------------------------
// "Ready to send": a pre-filled compose window in the right mailbox.
// ---------------------------------------------------------------------------

export type MailboxAddresses = Record<Mailbox, string>;

export const composeUrl = (
  mailbox: Mailbox,
  addresses: MailboxAddresses,
  to: string,
  subject: string,
  body: string,
): string => {
  const q = (v: string) => encodeURIComponent(v);
  if (mailbox === "weichert") {
    return `https://outlook.office.com/mail/deeplink/compose?to=${q(to)}&subject=${q(subject)}&body=${q(body)}`;
  }
  return `https://mail.google.com/mail/?authuser=${q(addresses[mailbox])}&view=cm&fs=1&to=${q(to)}&su=${q(subject)}&body=${q(body)}`;
};

export const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// The next scheduled brief run after "now", for "Awaiting processing" notes.
export const nextRun = (schedule: string[], now: Date): string => {
  const hhmm = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
  const sorted = [...schedule].sort();
  return (
    sorted.find((t) => t > hhmm) ?? `${sorted[0] ?? "07:41"} next working day`
  );
};
