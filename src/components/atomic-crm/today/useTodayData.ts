import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "../providers/supabase/supabase";
import {
  addDays,
  type MailboxAddresses,
  type SweepRun,
  type WorkItem,
} from "./todayLogic";

export type Person = {
  id: number;
  first_name: string | null;
  last_name: string | null;
  title: string | null;
  company_id: number | null;
  email_jsonb: { email: string }[] | null;
};

export type Meeting = {
  id: number;
  title: string;
  location: string | null;
  starts_at: string;
  company_id: number | null;
  prep_notes: string | null;
  status: string;
};

export type SourceMessage = {
  id: number;
  subject: string | null;
  mailbox: string | null;
  external_ids: { url?: string } | null;
};

export type Rules = {
  warmupMax: number;
  mainTaskStart: string;
  briefSchedule: string[];
  staleAfter: number;
  mailboxes: MailboxAddresses;
};

export type TodayData = {
  items: WorkItem[];
  people: Map<number, Person>;
  companies: Map<number, string>;
  suppliers: Map<number, string>;
  warmth: Map<number, string>;
  meetings: Meeting[];
  runs: SweepRun[];
  messages: Map<number, SourceMessage>;
  rules: Rules;
};

const DEFAULT_MAILBOXES: MailboxAddresses = {
  marmont: "bradley@marmontmaterial.com",
  personal: "bradley.rose.uk@gmail.com",
  weichert: "bradley@weichert.global",
};

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

const errorText = (e: unknown): string =>
  e instanceof Error ? e.message : "Unexpected error";

const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

const rows = async <T>(
  promise: PromiseLike<{ data: unknown; error: { message: string } | null }>,
) => {
  const { data, error } = await promise;
  check(error);
  return (data ?? []) as T[];
};

export const useTodayData = () => {
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    const db = getSupabaseClient();
    const today = todayIso();
    try {
      const [
        items,
        people,
        companies,
        suppliers,
        profiles,
        meetings,
        runs,
        settings,
      ] = await Promise.all([
        rows<WorkItem>(
          db
            .from("work_items")
            .select("*")
            .in("status", ["open", "snoozed"])
            .range(0, 1999),
        ),
        rows<Person>(
          db
            .from("contacts")
            .select("id,first_name,last_name,title,company_id,email_jsonb")
            .range(0, 4999),
        ),
        rows<{ id: number; name: string }>(
          db.from("companies").select("id,name").range(0, 4999),
        ),
        rows<{ id: number; name: string }>(
          db.from("suppliers").select("id,name"),
        ),
        rows<{ contact_id: number; warmth: string }>(
          db
            .from("contact_profiles")
            .select("contact_id,warmth")
            .range(0, 4999),
        ),
        rows<Meeting>(
          db
            .from("meetings")
            .select("*")
            .gte("starts_at", today)
            .lte("starts_at", addDays(today, 14))
            .order("starts_at"),
        ),
        rows<SweepRun>(
          db
            .from("sweep_runs")
            .select("source,started_at,finished_at,status")
            .order("started_at", { ascending: false })
            .limit(200),
        ),
        rows<{ key: string; value: unknown }>(
          db.from("rule_settings").select("key,value"),
        ),
      ]);
      const sourceIds = [
        ...new Set(items.flatMap((i) => i.source_message_ids ?? [])),
      ];
      const messages = sourceIds.length
        ? await rows<SourceMessage>(
            db
              .from("messages")
              .select("id,subject,mailbox,external_ids")
              .in("id", sourceIds),
          )
        : [];
      const setting = (key: string) =>
        settings.find((s) => s.key === key)?.value;
      setData({
        items,
        people: new Map(people.map((p) => [p.id, p])),
        companies: new Map(companies.map((c) => [c.id, c.name])),
        suppliers: new Map(suppliers.map((s) => [s.id, s.name])),
        warmth: new Map(profiles.map((p) => [p.contact_id, p.warmth])),
        meetings: meetings.filter((m) => m.status !== "cancelled"),
        runs,
        messages: new Map(messages.map((m) => [m.id, m])),
        rules: {
          warmupMax: Number(setting("warmup_outreach_max") ?? 3),
          mainTaskStart: String(setting("main_task_start") ?? "11:00"),
          briefSchedule: (setting("brief_schedule") as
            string[] | undefined) ?? ["07:41", "13:41"],
          staleAfter: Number(setting("sweep_stale_after_working_days") ?? 1),
          mailboxes: {
            ...DEFAULT_MAILBOXES,
            ...((setting("mailboxes") as Partial<MailboxAddresses>) ?? {}),
          },
        },
      });
      setError(null);
    } catch (e: unknown) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const run = useCallback(
    async (change: () => Promise<void>) => {
      setSaving(true);
      try {
        await change();
        await reload();
      } catch (e: unknown) {
        setError(`Not saved: ${errorText(e)}`);
      } finally {
        setSaving(false);
      }
    },
    [reload],
  );

  // Every change to a suggestion is logged, so the brief learns from it.
  const update = (
    item: WorkItem,
    values: Partial<WorkItem>,
    override?: { kind: string; note?: string },
  ) =>
    run(async () => {
      const db = getSupabaseClient();
      const before = Object.fromEntries(
        Object.keys(values).map((k) => [k, item[k as keyof WorkItem]]),
      );
      const { error: e } = await db
        .from("work_items")
        .update(values)
        .eq("id", item.id);
      check(e);
      if (override) {
        const { error: e2 } = await db.from("overrides").insert({
          work_item_id: item.id,
          kind: override.kind,
          before,
          after: values,
          note: override.note ?? null,
        });
        check(e2);
      }
    });

  // Only one main task per day: clear any other before setting this one.
  const makeMainTask = (item: WorkItem) =>
    run(async () => {
      const db = getSupabaseClient();
      const today = todayIso();
      const { error: e } = await db
        .from("work_items")
        .update({ is_main_task: false })
        .eq("is_main_task", true)
        .eq("status", "open");
      check(e);
      const { error: e2 } = await db
        .from("work_items")
        .update({ is_main_task: true, due_on: today })
        .eq("id", item.id);
      check(e2);
    });

  return { data, error, saving, reload, update, makeMainTask };
};
