import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "../providers/supabase/supabase";
import {
  STATE_TO_KIND,
  cellFor,
  isActive,
  type CellState,
  type Company,
  type Decision,
  type Engagement,
  type OrgProfile,
  type Supplier,
} from "./accountsLogic";

export type AccountsData = {
  companies: Company[];
  profiles: OrgProfile[];
  suppliers: Supplier[];
  decisions: Decision[];
};

const SOURCE = "Bradley, Accounts screen";

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

const errorText = (e: unknown): string =>
  e instanceof Error ? e.message : "Unexpected error";

const loadTable = async <T>(table: string, columns: string): Promise<T[]> => {
  const { data, error } = await getSupabaseClient()
    .from(table)
    .select(columns)
    .range(0, 4999);
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as T[];
};

const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export const useAccountsData = () => {
  const [data, setData] = useState<AccountsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [companies, profiles, suppliers, decisions] = await Promise.all([
        loadTable<Company>("companies", "id,name"),
        loadTable<OrgProfile>(
          "organisation_profiles",
          "company_id,level,parent_company_id,company_type,engagement,report_name,report_position",
        ),
        loadTable<Supplier>("suppliers", "id,name,principal,sort_order,active"),
        loadTable<Decision>(
          "decisions",
          "id,scope,company_id,supplier_id,kind,detail,source,decided_on,verification,ends_on",
        ),
      ]);
      setData({ companies, profiles, suppliers, decisions });
      setError(null);
    } catch (e: unknown) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Every change saves at once, then the screen reloads from the database.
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

  const setEngagement = (companyId: number, engagement: Engagement | null) =>
    run(async () => {
      const { error: e } = await getSupabaseClient()
        .from("organisation_profiles")
        .update({ engagement })
        .eq("company_id", companyId);
      check(e);
    });

  const setParent = (companyId: number, parentId: number | null) =>
    run(async () => {
      const { error: e } = await getSupabaseClient()
        .from("organisation_profiles")
        .update({ parent_company_id: parentId })
        .eq("company_id", companyId);
      check(e);
    });

  // Changing a cell ends the company's own rule for that supplier (history is kept)
  // and adds a new rule only when the wanted state differs from what would apply anyway.
  const setCell = (companyId: number, supplierId: number, wanted: CellState) =>
    run(async () => {
      if (!data) return;
      const today = todayIso();
      const supabase = getSupabaseClient();
      const own = data.decisions.filter(
        (d) =>
          d.company_id === companyId &&
          d.supplier_id === supplierId &&
          isActive(d, today) &&
          Object.values(STATE_TO_KIND).includes(d.kind),
      );
      if (own.length > 0) {
        const { error: e } = await supabase
          .from("decisions")
          .update({ ends_on: today })
          .in(
            "id",
            own.map((d) => d.id),
          );
        check(e);
      }
      const remaining = data.decisions.filter((d) => !own.includes(d));
      const profiles = new Map(data.profiles.map((p) => [p.company_id, p]));
      const fallback = cellFor(
        companyId,
        supplierId,
        profiles,
        remaining,
        today,
      );
      if (fallback.state === wanted) return;
      const level = profiles.get(companyId)?.level ?? "brand";
      const { error: e } = await supabase.from("decisions").insert({
        scope: level,
        company_id: companyId,
        supplier_id: supplierId,
        kind: STATE_TO_KIND[wanted],
        source: SOURCE,
        decided_on: today,
        verification: "verified",
      });
      check(e);
    });

  const createGroup = (name: string) =>
    run(async () => {
      const supabase = getSupabaseClient();
      const { data: rows, error: e } = await supabase
        .from("companies")
        .insert({ name })
        .select("id")
        .single();
      check(e);
      const { error: e2 } = await supabase
        .from("organisation_profiles")
        .upsert({ company_id: (rows as { id: number }).id, level: "group" });
      check(e2);
    });

  return {
    data,
    error,
    saving,
    reload,
    setEngagement,
    setParent,
    setCell,
    createGroup,
  };
};
