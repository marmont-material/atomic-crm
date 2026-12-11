import { useMemo, useState } from "react";
import {
  AREA_TITLES,
  KIND_LABELS,
  buildTodayView,
  sweepHealth,
  type Line,
  type WorkItem,
} from "./todayLogic";
import { WorkCard } from "./WorkCard";
import { todayIso, useTodayData, type TodayData } from "./useTodayData";

const SOURCE_LABELS: Record<string, string> = {
  marmont: "Marmont",
  personal: "Personal",
  weichert_outlook: "Weichert",
  carriers: "Carriers",
  calendar: "Calendar",
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

const lineLabel = (line: Line, data: TodayData) => {
  const first = line.items[0];
  const company =
    first.company_id !== null
      ? data.companies.get(first.company_id)
      : undefined;
  const person =
    first.contact_id !== null ? data.people.get(first.contact_id) : undefined;
  if (line.items.length > 1) {
    return {
      who: `${line.items.length} emails`,
      what: first.batch_key ?? first.title,
    };
  }
  return {
    who: [
      company,
      person
        ? `${person.first_name ?? ""} ${person.last_name ?? ""}`.trim()
        : null,
    ]
      .filter(Boolean)
      .join(" · "),
    what: first.why_now ?? first.title,
  };
};

interface SectionProps {
  title: string;
  lines: Line[];
  data: TodayData;
  saving: boolean;
  open: string | null;
  setOpen: (key: string | null) => void;
  onUpdate: (
    item: WorkItem,
    values: Partial<WorkItem>,
    override?: { kind: string; note?: string },
  ) => void;
  onMakeMain: (item: WorkItem) => void;
  accent?: string;
  empty?: string;
  collapsed?: boolean;
}

const Section = ({
  title,
  lines,
  data,
  saving,
  open,
  setOpen,
  onUpdate,
  onMakeMain,
  accent,
  empty,
  collapsed,
}: SectionProps) => {
  const [hidden, setHidden] = useState(collapsed ?? false);
  if (lines.length === 0 && !empty) return null;
  return (
    <section className="space-y-1">
      <button
        type="button"
        className={`flex w-full cursor-pointer items-center gap-2 text-left text-sm font-semibold uppercase tracking-wide ${accent ?? "text-muted-foreground"}`}
        onClick={() => setHidden((h) => !h)}
      >
        {hidden ? "▸" : "▾"} {title}
        <span className="font-normal">({lines.length})</span>
      </button>
      {!hidden && lines.length === 0 && (
        <p className="pl-5 text-sm text-muted-foreground">{empty}</p>
      )}
      {!hidden && (
        <div className="divide-y rounded-md border">
          {lines.map((line) => {
            const { who, what } = lineLabel(line, data);
            const first = line.items[0];
            const isOpen = open === line.key;
            return (
              <div key={line.key}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50"
                  onClick={() => setOpen(isOpen ? null : line.key)}
                >
                  <span className="w-48 shrink-0 truncate font-medium">
                    {who || first.title}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {what}
                  </span>
                  {first.pending_instruction && (
                    <span className="text-xs text-amber-600">
                      awaiting Claude
                    </span>
                  )}
                  <span className="shrink-0 rounded bg-muted px-2 py-0.5 text-xs">
                    {KIND_LABELS[first.kind] ?? first.kind}
                  </span>
                  {first.due_on && (
                    <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">
                      {shortDate(first.due_on)}
                    </span>
                  )}
                </button>
                {isOpen && (
                  <div className="space-y-2 bg-muted/30 p-3">
                    {line.items.map((item) => (
                      <WorkCard
                        key={item.id}
                        item={item}
                        data={data}
                        saving={saving}
                        onUpdate={(values, override) =>
                          onUpdate(item, values, override)
                        }
                        onMakeMain={() => onMakeMain(item)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export const TodayPage = () => {
  const { data, error, saving, update, makeMainTask } = useTodayData();
  const [open, setOpen] = useState<string | null>(null);
  const today = todayIso();

  const view = useMemo(
    () =>
      data ? buildTodayView(data.items, today, data.rules.warmupMax) : null,
    [data, today],
  );
  const health = useMemo(
    () =>
      data ? sweepHealth(data.runs, new Date(), data.rules.staleAfter) : [],
    [data],
  );

  const common = data && {
    data,
    saving,
    open,
    setOpen,
    onUpdate: update,
    onMakeMain: makeMainTask,
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">Today</h1>
        <span className="text-muted-foreground">
          {new Date().toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </span>
        <div
          className="ml-auto flex flex-wrap gap-1 text-xs"
          title="Last successful brief run per mailbox"
        >
          {health.map((h) => (
            <span
              key={h.source}
              className={`rounded px-2 py-0.5 ${h.stale ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" : "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200"}`}
            >
              {SOURCE_LABELS[h.source] ?? h.source}:{" "}
              {h.lastOk ? shortDate(h.lastOk) : "no run yet"}
            </span>
          ))}
        </div>
      </div>

      {error && <p className="text-red-600">{error}</p>}
      {!data && !error && <p className="text-muted-foreground">Loading...</p>}

      {data && view && common && (
        <>
          <Section
            title={AREA_TITLES.supplierReplies}
            lines={view.supplierReplies}
            accent="text-red-700 dark:text-red-300"
            {...common}
          />

          <section className="rounded-lg border-2 border-primary/40 p-4">
            <div className="mb-2 flex items-baseline gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                Today's main task
              </h2>
              <span className="text-sm text-muted-foreground">
                from {data.rules.mainTaskStart}: quick items first, then this
              </span>
            </div>
            {view.mainTask ? (
              <>
                <p className="mb-3 text-lg font-medium">
                  {view.mainTask.title}
                </p>
                <WorkCard
                  item={view.mainTask}
                  data={data}
                  saving={saving}
                  onUpdate={(values, override) =>
                    update(view.mainTask!, values, override)
                  }
                  onMakeMain={() => undefined}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No main task set. Use "Make main task" on any item below.
              </p>
            )}
          </section>

          <Section
            title={AREA_TITLES.mustDo}
            lines={view.mustDo}
            empty="Nothing due."
            {...common}
          />
          <Section
            title={AREA_TITLES.supplierWork}
            lines={view.supplierWork}
            {...common}
          />
          <Section
            title={AREA_TITLES.outreach}
            lines={view.outreach}
            {...common}
          />

          {data.meetings.length > 0 && (
            <section className="space-y-1">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Next 14 days
              </h2>
              <div className="divide-y rounded-md border text-sm">
                {data.meetings.map((m) => (
                  <div key={m.id} className="flex gap-3 px-3 py-2">
                    <span className="w-36 shrink-0 text-muted-foreground">
                      {shortDate(m.starts_at)}{" "}
                      {new Date(m.starts_at).toLocaleTimeString("en-GB", {
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Europe/London",
                      })}
                    </span>
                    <span className="flex-1">
                      {m.title}
                      {m.company_id !== null &&
                        data.companies.get(m.company_id) && (
                          <span className="text-muted-foreground">
                            {" "}
                            · {data.companies.get(m.company_id)}
                          </span>
                        )}
                    </span>
                    {m.status === "moved" && (
                      <span className="text-xs text-amber-600">moved</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <Section
            title={AREA_TITLES.later}
            lines={view.later}
            collapsed
            {...common}
          />

          {data.items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing here yet. The morning brief fills this screen once it
              writes to the CRM (build stage 4).
            </p>
          )}
        </>
      )}
    </div>
  );
};

TodayPage.path = "/today";
