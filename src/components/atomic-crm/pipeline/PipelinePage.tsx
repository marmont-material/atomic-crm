import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
} from "react";
import { Link } from "react-router";
import { History, LayoutGrid, List, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useCampaignData,
  type CampaignData,
} from "../campaigns/useCampaignData";
import { TYPE_LABELS, personLevel } from "../campaigns/campaignLogic";
import { LevelBadge } from "../levels/LevelBadge";
import {
  LEVELS,
  LEVEL_HINTS,
  LEVEL_LABELS,
  brandLevel,
  type Level,
  type LevelState,
} from "../levels/levels";
import { OpportunityEditor } from "./OpportunityEditor";
import {
  isOverdue,
  loadOpportunities,
  loadStages,
  needsNextStep,
  updateCard,
  type Opportunity,
  type Stage,
} from "./opportunities";

type Pipeline = "orders" | "engagement";
type View = "board" | "list";

const readStored = <T extends string>(
  key: string,
  fallback: T,
  allowed: T[],
): T => {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
};

const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable; the choice just isn't remembered.
  }
};

const Toggle = <T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string, React.ReactNode?][];
  onChange: (v: T) => void;
}) => (
  <div className="inline-flex rounded-lg border p-0.5">
    {options.map(([v, text, icon]) => (
      <button
        key={v}
        type="button"
        aria-pressed={value === v}
        onClick={() => onChange(v)}
        className={
          "inline-flex items-center gap-1 rounded-md px-3 py-1 text-sm " +
          (value === v ? "bg-foreground text-background" : "hover:bg-muted")
        }
      >
        {icon}
        {text}
      </button>
    ))}
  </div>
);

// Two pipelines: engagement (per brand, by relationship level) and orders
// (per opportunity: one supplier against one brand enquiry).
export const PipelinePage = () => {
  const [pipeline, setPipeline] = useState<Pipeline>(() =>
    readStored("pipeline.which", "orders", ["orders", "engagement"]),
  );
  const [view, setView] = useState<View>(() =>
    readStored("pipeline.view", "board", ["board", "list"]),
  );
  const { data, error: dataError } = useCampaignData();

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-2xl font-semibold">Pipeline</h1>
        <Toggle
          value={pipeline}
          options={[
            ["orders", "Orders"],
            ["engagement", "Engagement"],
          ]}
          onChange={(v) => {
            setPipeline(v);
            store("pipeline.which", v);
          }}
        />
        <Toggle
          value={view}
          options={[
            ["board", "Board", <LayoutGrid key="b" className="h-4 w-4" />],
            ["list", "List", <List key="l" className="h-4 w-4" />],
          ]}
          onChange={(v) => {
            setView(v);
            store("pipeline.view", v);
          }}
        />
      </div>
      <p aria-live="polite" className="text-sm text-red-600">
        {dataError}
      </p>
      {!data && !dataError && (
        <p className="text-muted-foreground">Loading...</p>
      )}
      {data && pipeline === "orders" && (
        <OrdersPipeline data={data} view={view} />
      )}
      {data && pipeline === "engagement" && (
        <EngagementPipeline data={data} view={view} />
      )}
    </div>
  );
};

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const OrdersPipeline = ({ data, view }: { data: CampaignData; view: View }) => {
  const [stages, setStages] = useState<Stage[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [supplier, setSupplier] = useState("");
  const [search, setSearch] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const [s, o] = await Promise.all([loadStages(), loadOpportunities()]);
      setStages(s);
      setOpportunities(o);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const visible = opportunities.filter(
    (o) =>
      (!supplier || String(o.supplier_id ?? "none") === supplier) &&
      (!search ||
        `${o.company_name} ${o.what}`
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  const columns = stages.filter((s) => showClosed || s.code !== "dropped");

  const move = async (id: number, stage: string) => {
    setOpportunities((list) =>
      list.map((o) => (o.id === id ? { ...o, stage_code: stage } : o)),
    );
    try {
      await updateCard(id, { stage_code: stage });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not move the card");
      reload();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> New opportunity
        </Button>
        <select
          aria-label="Supplier"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={supplier}
          onChange={(e) => setSupplier(e.target.value)}
        >
          <option value="">All suppliers</option>
          <option value="none">No supplier yet</option>
          {data.suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <Input
          aria-label="Search"
          placeholder="Search brand or product"
          className="h-9 w-56"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showClosed}
            onChange={() => setShowClosed(!showClosed)}
          />
          Show dropped
        </label>
      </div>
      <p aria-live="polite" className="text-sm text-red-600">
        {error}
      </p>
      {opportunities.length === 0 && !error && (
        <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
          No opportunities yet. Add the first one with "New opportunity", or
          from a company page.
        </div>
      )}

      {view === "board" ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columns.map((stage) => {
            const cards = visible.filter((o) => o.stage_code === stage.code);
            return (
              <div
                key={stage.code}
                className="flex w-64 shrink-0 flex-col gap-2 rounded-xl bg-muted p-2"
                onDragOver={(e: DragEvent) => e.preventDefault()}
                onDrop={(e: DragEvent) => {
                  const id = Number(e.dataTransfer.getData("text/plain"));
                  if (id) move(id, stage.code);
                }}
              >
                <div className="flex items-center justify-between px-1 text-sm font-medium">
                  {stage.label}
                  <span className="text-muted-foreground">{cards.length}</span>
                </div>
                {cards.map((o) => (
                  <OpportunityCard
                    key={o.id}
                    o={o}
                    stages={stages}
                    onOpen={() => setEditing(o)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr>
                <th className="p-2">Brand</th>
                <th className="p-2">What</th>
                <th className="p-2">Supplier</th>
                <th className="p-2">Stage</th>
                <th className="p-2">Next step</th>
                <th className="p-2">By</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible
                .filter((o) => showClosed || o.stage_code !== "dropped")
                .sort((a, b) =>
                  (a.next_due ?? "9999").localeCompare(b.next_due ?? "9999"),
                )
                .map((o) => (
                  <tr
                    key={o.id}
                    className="cursor-pointer hover:bg-muted"
                    onClick={() => setEditing(o)}
                  >
                    <td className="p-2 font-medium">{o.company_name}</td>
                    <td className="p-2">{o.what}</td>
                    <td className="p-2">{o.supplier_name ?? "None yet"}</td>
                    <td className="p-2">
                      {stages.find((s) => s.code === o.stage_code)?.label ??
                        o.stage_code}
                    </td>
                    <td className="p-2">
                      {o.next_step ?? (
                        <span className="text-amber-700">No next step</span>
                      )}
                    </td>
                    <td
                      className={"p-2 " + (isOverdue(o) ? "text-red-600" : "")}
                    >
                      {o.next_due ? formatDate(o.next_due) : ""}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <OpportunityEditor
        open={creating || !!editing}
        opportunity={editing}
        data={data}
        stages={stages}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={reload}
      />
    </div>
  );
};

const OpportunityCard = ({
  o,
  stages,
  onOpen,
}: {
  o: Opportunity;
  stages: Stage[];
  onOpen: () => void;
}) => (
  <button
    type="button"
    draggable
    onDragStart={(e) => e.dataTransfer.setData("text/plain", String(o.id))}
    onClick={onOpen}
    className="space-y-1 rounded-lg border bg-background p-3 text-left text-sm shadow-xs hover:border-sky-600"
  >
    <div className="font-medium">{o.company_name}</div>
    <div>{o.what}</div>
    <div className="text-xs text-muted-foreground">
      {o.supplier_name ??
        (o.kind === "sourcing_request"
          ? "Sourcing request"
          : "No supplier yet")}
      {o.season ? ` · ${o.season}` : ""}
      {o.contacts.length ? ` · ${o.contacts.length} people` : ""}
    </div>
    {needsNextStep(o, stages) ? (
      <div className="text-xs text-amber-700 dark:text-amber-300">
        No next step
      </div>
    ) : o.next_step ? (
      <div
        className={
          "text-xs " + (isOverdue(o) ? "text-red-600" : "text-muted-foreground")
        }
      >
        {o.next_step}
        {o.next_due && ` · ${formatDate(o.next_due)}`}
      </div>
    ) : null}
  </button>
);

type BrandRow = {
  id: number;
  name: string;
  country: string | null;
  type: string | null;
  state: LevelState;
  best: string | null;
  people: number;
};

const EngagementPipeline = ({
  data,
  view,
}: {
  data: CampaignData;
  view: View;
}) => {
  const [types, setTypes] = useState<string[]>(["brand"]);
  const [country, setCountry] = useState("");
  const [search, setSearch] = useState("");

  const rows = useMemo<BrandRow[]>(() => {
    const today = new Date();
    const byCompany = new Map<number, { state: LevelState; name: string }[]>();
    for (const p of data.people) {
      if (!p.company_id || (p.status && p.status !== "active")) continue;
      const state = personLevel(p, data.staleMonths, today);
      byCompany.set(p.company_id, [
        ...(byCompany.get(p.company_id) ?? []),
        { state, name: p.name },
      ]);
    }
    return [...data.companies.values()].map((c) => {
      const people = byCompany.get(c.id) ?? [];
      const state = brandLevel(people.map((p) => p.state));
      const best =
        people.find((p) => p.state.level === state.level)?.name ?? null;
      return {
        id: c.id,
        name: c.name,
        country: c.country,
        type: c.company_type,
        state,
        best,
        people: people.length,
      };
    });
  }, [data]);

  const visible = rows
    .filter(
      (r) =>
        (types.length === 0 || types.includes(r.type ?? "unknown")) &&
        (!country || r.country === country) &&
        (!search || r.name.toLowerCase().includes(search.toLowerCase())),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const typeOptions: [string, string][] = [
    ...Object.entries(TYPE_LABELS),
    ["unknown", "Type unknown"],
  ];

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Each brand sits at the level of its warmest person. Change a person's
        level on their contact page.
        <History className="mx-1 inline h-3 w-3" />
        marks brands that were engaged but have gone quiet.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {typeOptions.map(([value, text]) => (
          <button
            key={value}
            type="button"
            aria-pressed={types.includes(value)}
            onClick={() =>
              setTypes(
                types.includes(value)
                  ? types.filter((t) => t !== value)
                  : [...types, value],
              )
            }
            className={
              "rounded-full border px-3 py-1 text-sm " +
              (types.includes(value)
                ? "border-sky-700 bg-sky-700 text-white"
                : "hover:bg-muted")
            }
          >
            {text}
          </button>
        ))}
        <select
          aria-label="Country"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
        >
          <option value="">All countries</option>
          {data.countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <Input
          aria-label="Search"
          placeholder="Search a brand"
          className="h-9 w-48"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {view === "board" ? (
        <div className="grid gap-3 md:grid-cols-4">
          {LEVELS.map((level: Level) => {
            const cards = visible.filter((r) => r.state.level === level);
            return (
              <div
                key={level}
                className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted p-2"
              >
                <div className="px-1">
                  <div className="flex items-center justify-between text-sm font-medium">
                    {LEVEL_LABELS[level]}
                    <span className="text-muted-foreground">
                      {cards.length}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {LEVEL_HINTS[level]}
                  </div>
                </div>
                <div className="flex max-h-[60vh] flex-col gap-2 overflow-auto">
                  {cards.map((r) => (
                    <Link
                      key={r.id}
                      to={`/companies/${r.id}/show`}
                      className="rounded-lg border bg-background p-2 text-sm hover:border-sky-600"
                    >
                      <div className="flex items-center gap-1 font-medium">
                        {r.state.stale && (
                          <History
                            className="h-3 w-3"
                            aria-label="Previously engaged"
                          />
                        )}
                        {r.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {[
                          r.country ?? "Country unknown",
                          r.best,
                          r.people ? `${r.people} people` : "No contacts",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr>
                <th className="p-2">Brand</th>
                <th className="p-2">Level</th>
                <th className="p-2">Country</th>
                <th className="p-2">Best contact</th>
                <th className="p-2">People</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible.map((r) => (
                <tr key={r.id} className="hover:bg-muted">
                  <td className="p-2 font-medium">
                    <Link
                      to={`/companies/${r.id}/show`}
                      className="hover:underline"
                    >
                      {r.name}
                    </Link>
                  </td>
                  <td className="p-2">
                    <LevelBadge level={r.state.level} stale={r.state.stale} />
                  </td>
                  <td className="p-2">{r.country ?? "Unknown"}</td>
                  <td className="p-2">{r.best ?? ""}</td>
                  <td className="p-2">{r.people}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

PipelinePage.path = "/pipeline";
