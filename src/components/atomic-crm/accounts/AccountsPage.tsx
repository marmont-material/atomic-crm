import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  ENGAGEMENT_LABELS,
  TRACKER_LEGEND,
  buildAccountRows,
  buildTrackerRows,
  cellFor,
  matchesSearch,
  supplierColumns,
  type AccountRow,
  type Engagement,
} from "./accountsLogic";
import { SupplierCell } from "./SupplierCell";
import { todayIso, useAccountsData } from "./useAccountsData";
import { downloadXlsx } from "./xlsx";

const ENGAGEMENTS = Object.keys(ENGAGEMENT_LABELS) as Engagement[];

const selectClass =
  "h-8 rounded-md border bg-background px-2 text-sm disabled:opacity-50";

export const AccountsPage = () => {
  const {
    data,
    error,
    saving,
    setEngagement,
    setParent,
    setCell,
    createGroup,
  } = useAccountsData();
  const [search, setSearch] = useState("");
  const [trackerOnly, setTrackerOnly] = useState(true);
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const [newGroup, setNewGroup] = useState("");
  const today = todayIso();

  const view = useMemo(() => {
    if (!data) return null;
    const active = data.decisions;
    return {
      rows: buildAccountRows(
        data.companies,
        data.profiles,
        { trackerOnly },
        active,
      ).filter((r) => matchesSearch(r, search)),
      suppliers: supplierColumns(data.suppliers),
      profileMap: new Map(data.profiles.map((p) => [p.company_id, p])),
      names: new Map(data.companies.map((c) => [c.id, c.name])),
      groups: data.profiles
        .filter((p) => p.level === "group")
        .map((p) => ({
          id: p.company_id,
          name: data.companies.find((c) => c.id === p.company_id)?.name ?? "",
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [data, trackerOnly, search]);

  const exportTracker = () => {
    if (!data) return;
    const { header, rows } = buildTrackerRows(
      data.companies,
      data.profiles,
      data.suppliers,
      data.decisions,
      today,
    );
    downloadXlsx(
      {
        name: "Sheet1",
        header,
        rows,
        footer: TRACKER_LEGEND,
        widths: [32, 18, ...header.slice(2).map(() => 16)],
      },
      `Customer Tracker ${today}.xlsx`,
    );
  };

  const toggle = (id: number) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderRow = (row: AccountRow, isChild: boolean) => {
    if (!view) return null;
    const isGroup = row.profile.level === "group";
    const parentName =
      row.profile.parent_company_id !== null
        ? (view.names.get(row.profile.parent_company_id) ?? null)
        : null;
    return (
      <tr
        key={row.company.id}
        className={
          isGroup ? "border-t-2 bg-muted/50 font-semibold" : "border-t"
        }
      >
        <td className={`p-2 ${isChild ? "pl-8" : ""}`}>
          {isGroup && (
            <button
              type="button"
              className="mr-2 w-4 cursor-pointer text-muted-foreground"
              onClick={() => toggle(row.company.id)}
              aria-label={
                closed.has(row.company.id) ? "Open group" : "Close group"
              }
            >
              {closed.has(row.company.id) ? "▸" : "▾"}
            </button>
          )}
          <Link
            to={`/companies/${row.company.id}/show`}
            className="hover:underline"
          >
            {row.company.name}
          </Link>
          {isGroup && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              group · {row.children.length}
            </span>
          )}
        </td>
        <td className="p-2">
          {!isGroup && (
            <select
              className={selectClass}
              value={row.profile.engagement ?? ""}
              disabled={saving}
              onChange={(e) =>
                setEngagement(
                  row.company.id,
                  (e.target.value || null) as Engagement | null,
                )
              }
            >
              <option value="">Not on tracker</option>
              {ENGAGEMENTS.map((e) => (
                <option key={e} value={e}>
                  {ENGAGEMENT_LABELS[e]}
                </option>
              ))}
            </select>
          )}
        </td>
        <td className="p-2">
          {!isGroup && (
            <select
              className={selectClass}
              value={row.profile.parent_company_id ?? ""}
              disabled={saving}
              onChange={(e) =>
                setParent(
                  row.company.id,
                  e.target.value ? Number(e.target.value) : null,
                )
              }
            >
              <option value="">No group</option>
              {view.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </td>
        {view.suppliers.map((s) => (
          <td key={s.id} className="p-1 text-center">
            <SupplierCell
              cell={cellFor(
                row.company.id,
                s.id,
                view.profileMap,
                data!.decisions,
                today,
              )}
              groupName={parentName}
              disabled={saving}
              onChange={(state) => setCell(row.company.id, s.id, state)}
            />
          </td>
        ))}
      </tr>
    );
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-4 text-2xl font-semibold">Accounts</h1>
        <Input
          className="h-8 w-56"
          placeholder="Find a brand or group"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={trackerOnly} onCheckedChange={setTrackerOnly} />
          Tracker accounts only
        </label>
        <div className="ml-auto flex items-center gap-2">
          <Input
            className="h-8 w-40"
            placeholder="New group name"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={saving || !newGroup.trim()}
            onClick={() =>
              createGroup(newGroup.trim()).then(() => setNewGroup(""))
            }
          >
            Add group
          </Button>
          <Button size="sm" onClick={exportTracker} disabled={!data}>
            Export for Weichert
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Click a supplier box to change it.{" "}
        <b className="text-red-700">Direct</b> = the supplier handles the
        account. <b className="text-green-700">Mine</b> = agreed as yours.{" "}
        <b className="text-amber-700">Check first</b> = ask before approaching.
        A ? means not yet confirmed. "via" means the rule comes from the group.
      </p>

      {error && <p className="text-red-600">{error}</p>}
      {!view && !error && <p className="text-muted-foreground">Loading...</p>}

      {view && (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-background">
              <tr className="text-left">
                <th className="p-2">Account</th>
                <th className="p-2">Status</th>
                <th className="p-2">Group</th>
                {view.suppliers.map((s) => (
                  <th key={s.id} className="p-2 text-center text-xs">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.rows.flatMap((row) => [
                renderRow(row, false),
                ...(closed.has(row.company.id)
                  ? []
                  : row.children.map((c) => renderRow(c, true))),
              ])}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

AccountsPage.path = "/accounts";
