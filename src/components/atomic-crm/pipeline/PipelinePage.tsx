import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
} from "react";
import { Link } from "react-router";
import { ExternalLink, History, LayoutGrid, List, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useCampaignData,
  type CampaignData,
} from "../campaigns/useCampaignData";
import { TYPE_LABELS, personLevel } from "../campaigns/campaignLogic";
import { LevelBadge } from "../levels/LevelBadge";
import { peopleToChange, setPeopleLevel } from "../levels/setBrandLevel";
import {
  LEVELS,
  LEVEL_HINTS,
  LEVEL_LABELS,
  brandLevel,
  type Level,
  type LevelState,
} from "../levels/levels";
import { ProgrammeEditor } from "./ProgrammeEditor";
import {
  isLate,
  loadProgrammes,
  loadStages,
  programmeNext,
  programmeStage,
  updateLine,
  type Programme,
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
  const { data, error: dataError, reload } = useCampaignData();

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
        <EngagementPipeline data={data} view={view} onChanged={reload} />
      )}
    </div>
  );
};

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const OrdersPipeline = ({ data, view }: { data: CampaignData; view: View }) => {
  const [stages, setStages] = useState<Stage[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [supplier, setSupplier] = useState("");
  const [search, setSearch] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([loadStages(), loadProgrammes()]);
      setStages(s);
      setProgrammes(p);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const closed = (p: Programme) =>
    p.status !== "open" || programmeStage(p, stages) === "dropped";
  const visible = programmes.filter(
    (p) =>
      (showClosed || !closed(p)) &&
      (!supplier ||
        (supplier === "none"
          ? p.lines.every((l) => !l.supplier_id)
          : p.lines.some((l) => String(l.supplier_id) === supplier))) &&
      (!search ||
        `${p.company_name} ${p.for_company_name ?? ""} ${p.name} ${p.lines.map((l) => l.what).join(" ")}`
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  const columns = stages.filter((s) => showClosed || s.code !== "dropped");
  const editing = programmes.find((p) => p.id === editingId) ?? null;

  // A card can be dragged when it has one live line: the stage belongs to it.
  const move = async (programmeId: number, stage: string) => {
    const p = programmes.find((x) => x.id === programmeId);
    const live = p?.lines.filter((l) => l.stage_code !== "dropped") ?? [];
    if (!p || live.length !== 1) {
      setError(
        live.length > 1
          ? "This opportunity has several lines: open it and set each line's stage."
          : "Add a line first: the stage belongs to a fabric or product.",
      );
      return;
    }
    try {
      await updateLine(live[0], { stage_code: stage });
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not move the card");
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
          placeholder="Search brand, opportunity or fabric"
          className="h-9 w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showClosed}
            onChange={() => setShowClosed(!showClosed)}
          />
          Show closed and dropped
        </label>
      </div>
      <p aria-live="polite" className="text-sm text-red-600">
        {error}
      </p>
      {programmes.length === 0 && !error && (
        <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
          No opportunities yet. Add the first one with "New opportunity", or
          from a company page.
        </div>
      )}

      {view === "board" ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columns.map((stage) => {
            const cards = visible.filter(
              (p) => programmeStage(p, stages) === stage.code,
            );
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
                {cards.map((p) => (
                  <ProgrammeCard
                    key={p.id}
                    p={p}
                    stages={stages}
                    onOpen={() => setEditingId(p.id)}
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
                <th className="p-2">Buyer</th>
                <th className="p-2">Opportunity</th>
                <th className="p-2">Lines</th>
                <th className="p-2">Stage</th>
                <th className="p-2">Next step</th>
                <th className="p-2">By</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible
                .map((p) => ({ p, next: programmeNext(p) }))
                .sort((a, b) =>
                  (a.next.due ?? "9999").localeCompare(b.next.due ?? "9999"),
                )
                .map(({ p, next }) => (
                  <tr
                    key={p.id}
                    className="cursor-pointer hover:bg-muted"
                    onClick={() => setEditingId(p.id)}
                  >
                    <td className="p-2 font-medium">
                      {p.company_name}
                      {p.for_company_name && (
                        <span className="text-muted-foreground">
                          {" "}
                          for {p.for_company_name}
                        </span>
                      )}
                    </td>
                    <td className="p-2">{p.name}</td>
                    <td className="p-2">
                      {p.lines
                        .map(
                          (l) =>
                            `${l.what}${l.supplier_name ? ` (${l.supplier_name})` : ""}`,
                        )
                        .join(", ")}
                    </td>
                    <td className="p-2">
                      {
                        stages.find((s) => s.code === programmeStage(p, stages))
                          ?.label
                      }
                    </td>
                    <td className="p-2">
                      {next.step ?? (
                        <span className="text-amber-700">No next step</span>
                      )}
                    </td>
                    <td
                      className={
                        "p-2 " + (isLate(next.due) ? "text-red-600" : "")
                      }
                    >
                      {next.due ? formatDate(next.due) : ""}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <ProgrammeEditor
        open={creating || !!editing}
        programme={editing}
        data={data}
        stages={stages}
        onClose={() => {
          setCreating(false);
          setEditingId(null);
        }}
        onSaved={async (createdId) => {
          await reload();
          if (createdId) {
            setCreating(false);
            setEditingId(createdId);
          }
        }}
      />
    </div>
  );
};

const ProgrammeCard = ({
  p,
  stages,
  onOpen,
}: {
  p: Programme;
  stages: Stage[];
  onOpen: () => void;
}) => {
  const next = programmeNext(p);
  const live = p.lines.filter((l) => l.stage_code !== "dropped");
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", String(p.id))}
      onClick={onOpen}
      className="space-y-1 rounded-lg border bg-background p-3 text-left text-sm shadow-xs hover:border-sky-600"
    >
      <div className="flex items-center gap-1 font-medium">
        {p.company_name}
        {p.external_link && (
          <ExternalLink
            className="h-3 w-3 text-muted-foreground"
            aria-label="Also tracked elsewhere"
          />
        )}
      </div>
      {p.for_company_name && (
        <div className="text-xs text-muted-foreground">
          for {p.for_company_name}
        </div>
      )}
      <div>{p.name}</div>
      {live.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {live.slice(0, 4).map((l) => (
            <li key={l.id}>
              {l.what}
              {l.supplier_name ? ` · ${l.supplier_name}` : ""}
              {live.length > 1
                ? ` · ${stages.find((s) => s.code === l.stage_code)?.label ?? ""}`
                : ""}
            </li>
          ))}
          {live.length > 4 && <li>and {live.length - 4} more</li>}
        </ul>
      )}
      {next.step ? (
        <div
          className={
            "text-xs " +
            (isLate(next.due) ? "text-red-600" : "text-muted-foreground")
          }
        >
          {next.step}
          {next.due && ` · ${formatDate(next.due)}`}
        </div>
      ) : (
        <div className="text-xs text-amber-700 dark:text-amber-300">
          No next step
        </div>
      )}
    </button>
  );
};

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
  onChanged,
}: {
  data: CampaignData;
  view: View;
  onChanged: () => void;
}) => {
  const [moveError, setMoveError] = useState("");
  const moveBrand = async (companyId: number, level: Level) => {
    const today = new Date();
    const people = data.people
      .filter(
        (p) =>
          p.company_id === companyId && (!p.status || p.status === "active"),
      )
      .map((p) => ({
        id: p.id,
        level: personLevel(p, data.staleMonths, today).level,
      }));
    if (people.length === 0) {
      setMoveError("This brand has no contacts yet: add someone first.");
      return;
    }
    try {
      await setPeopleLevel(peopleToChange(people, level), level);
      setMoveError("");
      onChanged();
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : "Could not move the brand");
    }
  };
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
        Each brand sits at the level of its warmest person. Drag a brand to
        another level, or change one person on their contact page.
        <History className="mx-1 inline h-3 w-3" />
        marks brands that were engaged but have gone quiet.
      </p>
      <p aria-live="polite" className="text-sm text-red-600">
        {moveError}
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
                onDragOver={(e: DragEvent) => e.preventDefault()}
                onDrop={(e: DragEvent) => {
                  const id = Number(e.dataTransfer.getData("text/plain"));
                  if (id) moveBrand(id, level);
                }}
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
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", String(r.id))
                      }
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
