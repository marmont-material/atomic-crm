import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "../providers/supabase/supabase";
import { TYPE_LABELS } from "../campaigns/campaignLogic";
import { LabelChip } from "./LabelEditor";
import {
  addHeading,
  attachLabel,
  confirmLabel,
  detachLabel,
  findOrCreateLabel,
  loadLabels,
  setHeading,
  type Heading,
  type Label,
} from "./labelsApi";

type Row = {
  id: number;
  name: string;
  type: string | null;
  country: string | null;
};
type Link_ = { company_id: number; label_id: number; confirmed: boolean };
type Show = "unlabelled" | "guesses" | "all";

// Quick sorting screen: label brands and mills in one pass.
export const LabelsPage = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [links, setLinks] = useState<Link_[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [show, setShow] = useState<Show>("unlabelled");
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [newHeading, setNewHeading] = useState("");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const supabase = getSupabaseClient();
    try {
      const [companies, profiles, companyLabels, all] = await Promise.all([
        supabase.from("companies").select("id,name,country").range(0, 4999),
        supabase
          .from("organisation_profiles")
          .select("company_id,company_type,country")
          .range(0, 4999),
        supabase
          .from("company_labels")
          .select("company_id,label_id,confirmed")
          .range(0, 9999),
        loadLabels(),
      ]);
      const failed = [companies, profiles, companyLabels].find((r) => r.error);
      if (failed?.error) throw new Error(failed.error.message);
      const byId = new Map((profiles.data ?? []).map((p) => [p.company_id, p]));
      setRows(
        (companies.data ?? [])
          .map((c) => ({
            id: c.id,
            name: c.name,
            type: byId.get(c.id)?.company_type ?? null,
            country: byId.get(c.id)?.country ?? c.country ?? null,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setLinks(companyLabels.data ?? []);
      setLabels(all.labels);
      setHeadings(all.headings);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  const linksBy = useMemo(() => {
    const map = new Map<number, Link_[]>();
    for (const l of links)
      map.set(l.company_id, [...(map.get(l.company_id) ?? []), l]);
    return map;
  }, [links]);

  const visible = rows.filter((r) => {
    const mine = linksBy.get(r.id) ?? [];
    if (show === "unlabelled" && mine.length > 0) return false;
    if (show === "guesses" && !mine.some((l) => !l.confirmed)) return false;
    if (type && (r.type ?? "") !== type) return false;
    return !search || r.name.toLowerCase().includes(search.toLowerCase());
  });

  const nameOf = (id: number) => labels.find((l) => l.id === id)?.name ?? "…";
  const unlabelledCount = rows.filter((r) => !linksBy.has(r.id)).length;
  const guessCount = rows.filter((r) =>
    (linksBy.get(r.id) ?? []).some((l) => !l.confirmed),
  ).length;

  const add = (companyId: number) =>
    run(async () => {
      const label = await findOrCreateLabel(drafts[companyId] ?? "", labels);
      await attachLabel("company", companyId, label.id);
      setDrafts((d) => ({ ...d, [companyId]: "" }));
    });

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Labels</h1>
        <p className="text-sm text-muted-foreground">
          What each company makes, sells or does. Solid labels are yours. Hollow
          ones with a "?" are Claude's guesses: click to confirm, or remove.
        </p>
      </div>
      <p aria-live="polite" className="text-sm text-red-600">
        {error}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["unlabelled", `Not labelled yet (${unlabelledCount})`],
            ["guesses", `Claude's guesses to check (${guessCount})`],
            ["all", `All (${rows.length})`],
          ] as [Show, string][]
        ).map(([value, text]) => (
          <Button
            key={value}
            size="sm"
            variant={show === value ? "default" : "outline"}
            aria-pressed={show === value}
            onClick={() => setShow(value)}
          >
            {text}
          </Button>
        ))}
        <select
          aria-label="Type"
          className="h-8 rounded-md border bg-background px-2 text-sm"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">All types</option>
          {Object.entries(TYPE_LABELS).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <Input
          aria-label="Search"
          placeholder="Search a name"
          className="h-8 w-48"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <datalist id="all-labels">
        {labels.map((l) => (
          <option key={l.id} value={l.name} />
        ))}
      </datalist>

      <div className="divide-y rounded-lg border">
        {visible.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">Nothing here.</p>
        )}
        {visible.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 p-3">
            <div className="w-56 min-w-0">
              <Link
                to={`/companies/${r.id}/show`}
                className="font-medium hover:underline"
              >
                {r.name}
              </Link>
              <div className="text-xs text-muted-foreground">
                {[
                  r.type ? (TYPE_LABELS[r.type] ?? r.type) : "Type unknown",
                  r.country ?? "Country unknown",
                ].join(" · ")}
              </div>
            </div>
            <div className="flex flex-1 flex-wrap gap-1">
              {(linksBy.get(r.id) ?? []).map((l) => (
                <LabelChip
                  key={l.label_id}
                  name={nameOf(l.label_id)}
                  guess={!l.confirmed}
                  onConfirm={() =>
                    run(() => confirmLabel("company", r.id, l.label_id))
                  }
                  onRemove={() =>
                    run(() => detachLabel("company", r.id, l.label_id))
                  }
                />
              ))}
            </div>
            <Input
              aria-label={`Add a label to ${r.name}`}
              list="all-labels"
              placeholder="Add label + Enter"
              className="h-8 w-48 text-xs"
              value={drafts[r.id] ?? ""}
              onChange={(e) =>
                setDrafts((d) => ({ ...d, [r.id]: e.target.value }))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add(r.id);
                }
              }}
            />
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Headings</h2>
        <p className="text-sm text-muted-foreground">
          Headings only tidy the filter menu. Move a label under a heading, or
          add a new heading.
        </p>
        <div className="divide-y rounded-lg border">
          {labels.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">No labels yet.</p>
          )}
          {labels.map((l) => (
            <div key={l.id} className="flex items-center gap-3 p-2 text-sm">
              <span className="w-56">{l.name}</span>
              <select
                aria-label={`Heading for ${l.name}`}
                className="h-8 rounded-md border bg-background px-2"
                value={l.heading_id ?? ""}
                onChange={(e) =>
                  run(() =>
                    setHeading(
                      l.id,
                      e.target.value ? Number(e.target.value) : null,
                    ),
                  )
                }
              >
                <option value="">No heading</option>
                {headings.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="New heading"
            placeholder="New heading"
            className="h-8 w-56"
            value={newHeading}
            onChange={(e) => setNewHeading(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              newHeading.trim()
                ? run(async () => {
                    await addHeading(newHeading, headings.length + 1);
                    setNewHeading("");
                  })
                : setError("Type a heading name first")
            }
          >
            Add heading
          </Button>
        </div>
      </section>
    </div>
  );
};

LabelsPage.path = "/labels";
