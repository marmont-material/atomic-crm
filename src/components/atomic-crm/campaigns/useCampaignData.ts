import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "../providers/supabase/supabase";
import { loadLabels, type Heading, type Label } from "../labels/labelsApi";
import type {
  CampaignCompany,
  CampaignPerson,
  LabelLink,
} from "./campaignLogic";
import {
  listRules,
  listSuppliers,
  type Supplier,
  type SupplierRule,
} from "../suppliers/suppliersApi";

export type CampaignData = {
  companies: Map<number, CampaignCompany>;
  people: CampaignPerson[];
  labels: Label[];
  headings: Heading[];
  countries: string[];
  recentDays: number;
  staleMonths: number;
  suppliers: Supplier[];
  rules: SupplierRule[];
};

type Row = Record<string, unknown>;

const fetchAll = async (table: string, columns: string): Promise<Row[]> => {
  const { data, error } = await getSupabaseClient()
    .from(table)
    .select(columns)
    .range(0, 9999);
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as unknown as Row[];
};

const group = (rows: Row[], key: string): Map<number, LabelLink[]> => {
  const map = new Map<number, LabelLink[]>();
  for (const r of rows) {
    const id = Number(r[key]);
    const link = {
      label_id: Number(r.label_id),
      confirmed: Boolean(r.confirmed),
      source: String(r.source),
    };
    map.set(id, [...(map.get(id) ?? []), link]);
  }
  return map;
};

const str = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;

export const useCampaignData = () => {
  const [data, setData] = useState<CampaignData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [
        companies,
        orgs,
        contacts,
        profiles,
        companyLabels,
        contactLabels,
        sends,
        rule,
        labels,
        suppliers,
        rules,
      ] = await Promise.all([
        fetchAll("companies", "id,name,country"),
        fetchAll(
          "organisation_profiles",
          "company_id,company_type,dishang,country",
        ),
        fetchAll(
          "contacts",
          "id,first_name,last_name,title,company_id,email_jsonb",
        ),
        fetchAll(
          "contact_profiles",
          "contact_id,warmth,contact_status,email_trust,own_labels_only,level,last_reply_at",
        ),
        fetchAll("company_labels", "company_id,label_id,confirmed,source"),
        fetchAll("contact_labels", "contact_id,label_id,confirmed,source"),
        fetchAll("send_log", "contact_id,sent_at"),
        fetchAll("rule_settings", "key,value"),
        loadLabels(),
        listSuppliers(),
        listRules(),
      ]);
      const orgBy = new Map(orgs.map((o) => [Number(o.company_id), o]));
      const companyLabelsBy = group(companyLabels, "company_id");
      const contactLabelsBy = group(contactLabels, "contact_id");
      const profileBy = new Map(profiles.map((p) => [Number(p.contact_id), p]));
      const lastSent = new Map<number, string>();
      for (const s of sends) {
        const id = Number(s.contact_id);
        const at = str(s.sent_at);
        if (id && at && (!lastSent.get(id) || at > lastSent.get(id)!))
          lastSent.set(id, at);
      }
      const companyMap = new Map<number, CampaignCompany>();
      for (const c of companies) {
        const id = Number(c.id);
        const org = orgBy.get(id);
        companyMap.set(id, {
          id,
          name: String(c.name),
          country: str(org?.country) ?? str(c.country),
          company_type: str(org?.company_type),
          dishang: str(org?.dishang),
          labels: companyLabelsBy.get(id) ?? [],
        });
      }
      const people: CampaignPerson[] = contacts.map((c) => {
        const id = Number(c.id);
        const profile = profileBy.get(id);
        const emails = (c.email_jsonb as { email?: string }[] | null) ?? [];
        return {
          id,
          name:
            [str(c.first_name), str(c.last_name)].filter(Boolean).join(" ") ||
            "No name",
          title: str(c.title),
          company_id: c.company_id ? Number(c.company_id) : null,
          email: emails.find((e) => e.email)?.email ?? null,
          warmth: str(profile?.warmth),
          level: str(profile?.level),
          last_reply_at: str(profile?.last_reply_at),
          status: str(profile?.contact_status),
          trust: str(profile?.email_trust),
          own_labels_only: Boolean(profile?.own_labels_only),
          labels: contactLabelsBy.get(id) ?? [],
          last_sent_at: lastSent.get(id) ?? null,
        };
      });
      const recent = rule.find((r) => r.key === "campaign_recent_days")?.value;
      const stale = rule.find((r) => r.key === "stale_after_months")?.value;
      setData({
        companies: companyMap,
        people,
        labels: labels.labels,
        headings: labels.headings,
        countries: [
          ...new Set(
            [...companyMap.values()]
              .map((c) => c.country)
              .filter(Boolean) as string[],
          ),
        ].sort(),
        recentDays: typeof recent === "number" ? recent : 30,
        staleMonths: typeof stale === "number" ? stale : 9,
        suppliers,
        rules,
      });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, reload };
};
