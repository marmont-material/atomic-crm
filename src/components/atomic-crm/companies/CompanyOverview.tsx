import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "../providers/supabase/supabase";
import { LevelBadge } from "../levels/LevelBadge";
import { useStaleMonths } from "../levels/useStaleMonths";
import { brandLevel, effectiveLevel } from "../levels/levels";
import { useCampaignData } from "../campaigns/useCampaignData";
import { ProgrammeEditor } from "../pipeline/ProgrammeEditor";
import {
  isLate,
  loadProgrammes,
  loadStages,
  programmeNext,
  programmeStage,
  type Programme,
  type Stage,
} from "../pipeline/opportunities";
import { LogBox, type LogEntry } from "./LogBox";
import { RULE_LABELS, rulesFor } from "../suppliers/suppliersApi";
import { STATUS_LABELS } from "../contacts/contactProfileLabels";

type Person = {
  id: number;
  name: string;
  title: string | null;
  level: string | null;
  last_reply_at: string | null;
  status: string | null;
  last_sent: string | null;
};

type Sent = {
  contact_id: number;
  supplier: string | null;
  sent_at: string;
  subject: string | null;
};

type Overview = {
  people: Person[];
  sends: Sent[];
  campaigns: string[];
  parent: { id: number; name: string } | null;
};

const fmt = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const rows = async (
  table: string,
  columns: string,
  key: string,
  value: number | number[],
) => {
  const query = getSupabaseClient().from(table).select(columns);
  const { data, error } = await (Array.isArray(value)
    ? query.in(key, value)
    : query.eq(key, value));
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as unknown as Record<string, unknown>[];
};

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

// What you need to know about a company before acting: who you know, where
// you stand per supplier, what's live and what's been sent.
export const CompanyOverview = ({
  companyId,
  companyName,
}: {
  companyId: number;
  companyName: string;
}) => {
  const staleMonths = useStaleMonths();
  const { data: directory } = useCampaignData();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const contacts = await rows(
        "contacts",
        "id,first_name,last_name,title",
        "company_id",
        companyId,
      );
      const ids = contacts.map((c) => Number(c.id));
      const [
        profiles,
        sends,
        recipients,
        org,
        allProgrammes,
        allStages,
        logRows,
      ] = await Promise.all([
        ids.length
          ? rows(
              "contact_profiles",
              "contact_id,level,last_reply_at,contact_status",
              "contact_id",
              ids,
            )
          : [],
        ids.length
          ? rows(
              "send_log",
              "contact_id,supplier,sent_at,subject",
              "contact_id",
              ids,
            )
          : [],
        rows(
          "campaign_recipients",
          "initiative_id,draft_status",
          "company_id",
          companyId,
        ),
        rows(
          "organisation_profiles",
          "parent_company_id",
          "company_id",
          companyId,
        ),
        loadProgrammes(),
        loadStages(),
        rows(
          "work_log",
          "id,kind,note,happened_on,contact_id",
          "company_id",
          companyId,
        ),
      ]);
      const profileBy = new Map(profiles.map((p) => [Number(p.contact_id), p]));
      const sendList: Sent[] = sends
        .map((s) => ({
          contact_id: Number(s.contact_id),
          supplier: str(s.supplier),
          sent_at: String(s.sent_at),
          subject: str(s.subject),
        }))
        .filter((s) => s.sent_at)
        .sort((a, b) => b.sent_at.localeCompare(a.sent_at));
      const lastSent = new Map<number, string>();
      for (const s of sendList)
        if (!lastSent.has(s.contact_id)) lastSent.set(s.contact_id, s.sent_at);
      const campaignIds = [
        ...new Set(recipients.map((r) => Number(r.initiative_id))),
      ];
      const campaigns = campaignIds.length
        ? await rows("initiatives", "name", "id", campaignIds)
        : [];
      const parentId = org[0]?.parent_company_id
        ? Number(org[0].parent_company_id)
        : null;
      const parent = parentId
        ? (await rows("companies", "id,name", "id", parentId))[0]
        : null;
      setOverview({
        people: contacts.map((c) => {
          const p = profileBy.get(Number(c.id));
          return {
            id: Number(c.id),
            name:
              [str(c.first_name), str(c.last_name)].filter(Boolean).join(" ") ||
              "No name",
            title: str(c.title),
            level: str(p?.level),
            last_reply_at: str(p?.last_reply_at),
            status: str(p?.contact_status),
            last_sent: lastSent.get(Number(c.id)) ?? null,
          };
        }),
        sends: sendList,
        campaigns: campaigns.map((c) => String(c.name)),
        parent: parent
          ? { id: Number(parent.id), name: String(parent.name) }
          : null,
      });
      setProgrammes(
        allProgrammes.filter(
          (p) => p.company_id === companyId || p.for_company_id === companyId,
        ),
      );
      setLog(
        logRows
          .map((r) => ({
            id: Number(r.id),
            kind: String(r.kind),
            note: String(r.note),
            happened_on: String(r.happened_on),
          }))
          .sort((a, b) => b.happened_on.localeCompare(a.happened_on)),
      );
      setStages(allStages);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!overview) return null;

  const states = overview.people
    .filter((p) => !p.status || p.status === "active")
    .map((p) => effectiveLevel(p.level, p.last_reply_at, staleMonths));
  const brand = brandLevel(states);
  const live = programmes.filter(
    (p) => p.status === "open" && programmeStage(p, stages) !== "dropped",
  );
  const liveLines = live.flatMap((p) =>
    p.lines.filter((l) => l.stage_code !== "dropped"),
  );
  const asSupplier = (directory?.suppliers ?? []).filter(
    (s) => s.company_id === companyId,
  );
  const editing = programmes.find((p) => p.id === editingId) ?? null;
  const stageLabel = (code: string) =>
    stages.find((s) => s.code === code)?.label ?? code;

  const supplierStatus = (supplierId: number, supplierName: string) => {
    const hit = directory
      ? rulesFor(directory.rules, companyName, supplierId)[0]
      : undefined;
    if (hit && hit.rule !== "allowed")
      return {
        text: RULE_LABELS[hit.rule] ?? hit.rule,
        tone: "text-red-700 dark:text-red-300",
      };
    const opp = liveLines.find((o) => o.supplier_id === supplierId);
    if (opp)
      return {
        text: `${stageLabel(opp.stage_code)}: ${opp.what}`,
        tone: "text-sky-700 dark:text-sky-300",
      };
    const sent = overview.sends.find(
      (s) => s.supplier?.toLowerCase() === supplierName.toLowerCase(),
    );
    if (sent) return { text: `Emailed ${fmt(sent.sent_at)}`, tone: "" };
    return { text: "Not approached", tone: "text-muted-foreground" };
  };

  return (
    <div className="mb-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Brand level</span>
        <LevelBadge level={brand.level} stale={brand.stale} />
        {brand.stale && (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <History className="h-3 w-3" /> Previously engaged: worth returning
            to
          </span>
        )}
        {asSupplier.map((s) => (
          <Link
            key={s.id}
            to={`/suppliers/${s.id}`}
            className="rounded bg-muted px-2 py-0.5 text-xs hover:underline"
          >
            Also a supplier: {s.name}
          </Link>
        ))}
        {overview.parent && (
          <span className="text-muted-foreground">
            Part of{" "}
            <Link
              to={`/companies/${overview.parent.id}/show`}
              className="underline"
            >
              {overview.parent.name}
            </Link>
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-2 rounded-xl border p-3">
          <h3 className="font-medium">
            Who you know ({overview.people.length})
          </h3>
          {overview.people.length === 0 && (
            <p className="text-sm text-muted-foreground">No contacts yet.</p>
          )}
          <div className="max-h-64 divide-y overflow-auto">
            {overview.people.map((p) => {
              const state = effectiveLevel(
                p.level,
                p.last_reply_at,
                staleMonths,
              );
              const blocked = p.status && p.status !== "active";
              return (
                <Link
                  key={p.id}
                  to={`/contacts/${p.id}/show`}
                  className="flex items-center gap-2 py-1.5 text-sm hover:bg-muted"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {p.name}
                    {p.title && (
                      <span className="text-muted-foreground">, {p.title}</span>
                    )}
                  </span>
                  {blocked ? (
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-200">
                      {STATUS_LABELS[p.status!] ?? p.status}
                    </span>
                  ) : (
                    <LevelBadge level={state.level} stale={state.stale} />
                  )}
                  <span className="w-24 text-right text-xs text-muted-foreground">
                    {p.last_sent ? `sent ${fmt(p.last_sent)}` : ""}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="space-y-2 rounded-xl border p-3">
          <h3 className="font-medium">Where you stand per supplier</h3>
          <div className="divide-y">
            {(directory?.suppliers ?? [])
              .filter((s) => s.active)
              .map((s) => {
                const status = supplierStatus(s.id, s.name);
                return (
                  <div
                    key={s.id}
                    className="flex items-center gap-3 py-1.5 text-sm"
                  >
                    <Link
                      to={`/suppliers/${s.id}`}
                      className="w-32 shrink-0 font-medium hover:underline"
                    >
                      {s.name}
                    </Link>
                    <span className={"min-w-0 flex-1 truncate " + status.tone}>
                      {status.text}
                    </span>
                  </div>
                );
              })}
          </div>
        </section>
      </div>

      <section className="space-y-2 rounded-xl border p-3">
        <div className="flex items-center justify-between">
          <h3 className="font-medium">Live opportunities ({live.length})</h3>
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New opportunity
          </Button>
        </div>
        {live.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing live.</p>
        )}
        <div className="divide-y">
          {live.map((p) => {
            const next = programmeNext(p);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setEditingId(p.id)}
                className="w-full space-y-1 py-2 text-left text-sm hover:bg-muted"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex-1 font-medium">
                    {p.name}
                    {p.company_id !== companyId && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        (bought by {p.company_name})
                      </span>
                    )}
                    {p.for_company_name && p.company_id === companyId && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        for {p.for_company_name}
                      </span>
                    )}
                  </span>
                  <span className="rounded bg-muted px-2 py-0.5 text-xs">
                    {stageLabel(programmeStage(p, stages))}
                  </span>
                  <span
                    className={
                      "text-xs " +
                      (isLate(next.due)
                        ? "text-red-600"
                        : "text-muted-foreground")
                    }
                  >
                    {next.step ?? "No next step"}
                    {next.due && ` · ${fmt(next.due)}`}
                  </span>
                </div>
                {p.lines.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    {p.lines
                      .filter((l) => l.stage_code !== "dropped")
                      .map(
                        (l) =>
                          `${l.what}${l.supplier_name ? ` (${l.supplier_name}, ${stageLabel(l.stage_code).toLowerCase()})` : ""}`,
                      )
                      .join(" · ")}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <LogBox
        companyId={companyId}
        entries={log}
        people={overview.people.map((p) => ({ id: p.id, name: p.name }))}
        onSaved={load}
      />

      <section className="space-y-2 rounded-xl border p-3">
        <h3 className="font-medium">What's been sent</h3>
        {overview.campaigns.length > 0 && (
          <div className="text-sm">
            <span className="text-muted-foreground">Campaigns: </span>
            {overview.campaigns.join(", ")}
          </div>
        )}
        {overview.sends.length === 0 && (
          <p className="text-sm text-muted-foreground">No emails logged yet.</p>
        )}
        <div className="divide-y">
          {overview.sends.slice(0, 5).map((s, i) => (
            <div key={i} className="flex gap-3 py-1 text-sm">
              <span className="w-28 shrink-0 text-muted-foreground">
                {fmt(s.sent_at)}
              </span>
              <span className="w-32 shrink-0 truncate">
                {overview.people.find((p) => p.id === s.contact_id)?.name ?? ""}
              </span>
              <span className="min-w-0 flex-1 truncate">{s.subject ?? ""}</span>
              {s.supplier && (
                <span className="text-xs text-muted-foreground">
                  {s.supplier}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {directory && (
        <ProgrammeEditor
          open={creating || !!editing}
          programme={editing}
          data={directory}
          stages={stages}
          presetCompanyId={companyId}
          onClose={() => {
            setCreating(false);
            setEditingId(null);
          }}
          onSaved={async (createdId) => {
            await load();
            if (createdId) {
              setCreating(false);
              setEditingId(createdId);
            }
          }}
        />
      )}
    </div>
  );
};
