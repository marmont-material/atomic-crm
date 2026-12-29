import { getSupabaseClient } from "../providers/supabase/supabase";
import type { Audience } from "./campaignLogic";

export type Campaign = {
  id: number;
  name: string;
  status: string;
  supplier_id: number | null;
  mailbox: string | null;
  notes: string | null;
  audience: unknown;
  base_subject: string | null;
  base_body: string | null;
  created_at: string;
};

export type Recipient = {
  id: number;
  initiative_id: number;
  contact_id: number;
  company_id: number | null;
  pass: "main" | "more_people" | "similar";
  picked_by: "bradley" | "claude" | "app";
  included: boolean;
  draft_status:
    "none" | "requested" | "written" | "in_gmail" | "sent" | "replied";
  draft_subject: string | null;
  draft_body: string | null;
  hand_edited: boolean;
};

export type NewRecipient = Pick<
  Recipient,
  "contact_id" | "company_id" | "pass" | "picked_by"
>;

const COLUMNS =
  "id,name,status,supplier_id,mailbox,notes,audience,base_subject,base_body,created_at";

const check = <T>(result: {
  data: T | null;
  error: { message: string } | null;
}): T => {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
};

export const listCampaigns = async (): Promise<Campaign[]> =>
  check(
    await getSupabaseClient()
      .from("initiatives")
      .select(COLUMNS)
      .eq("kind", "campaign")
      .order("created_at", { ascending: false }),
  ) ?? [];

export const createCampaign = async (name: string): Promise<Campaign> =>
  check(
    await getSupabaseClient()
      .from("initiatives")
      .insert({
        name: name.trim(),
        kind: "campaign",
        status: "planned",
        mailbox: "marmont",
      })
      .select(COLUMNS)
      .single(),
  ) as Campaign;

export const getCampaign = async (id: number): Promise<Campaign> =>
  check(
    await getSupabaseClient()
      .from("initiatives")
      .select(COLUMNS)
      .eq("id", id)
      .single(),
  ) as Campaign;

export const updateCampaign = async (
  id: number,
  changes: Partial<Omit<Campaign, "id" | "created_at" | "audience">> & {
    audience?: Audience;
  },
) => {
  check(
    await getSupabaseClient().from("initiatives").update(changes).eq("id", id),
  );
};

export const listSuppliers = async (): Promise<
  { id: number; name: string }[]
> =>
  check(
    await getSupabaseClient().from("suppliers").select("id,name").order("name"),
  ) ?? [];

export const listRecipients = async (
  campaignId: number,
): Promise<Recipient[]> =>
  check(
    await getSupabaseClient()
      .from("campaign_recipients")
      .select("*")
      .eq("initiative_id", campaignId)
      .order("id"),
  ) ?? [];

// Replaces the main list. People who already have a draft or were sent to are kept.
export const saveMainList = async (
  campaignId: number,
  rows: NewRecipient[],
  existing: Recipient[],
) => {
  const supabase = getSupabaseClient();
  const keep = new Set(rows.map((r) => r.contact_id));
  const drop = existing
    .filter(
      (r) =>
        r.pass === "main" &&
        r.draft_status === "none" &&
        !keep.has(r.contact_id),
    )
    .map((r) => r.id);
  if (drop.length > 0)
    check(await supabase.from("campaign_recipients").delete().in("id", drop));
  await addRecipients(campaignId, rows);
};

export const addRecipients = async (
  campaignId: number,
  rows: NewRecipient[],
) => {
  if (rows.length === 0) return;
  check(
    await getSupabaseClient()
      .from("campaign_recipients")
      .upsert(
        rows.map((r) => ({ ...r, initiative_id: campaignId, included: true })),
        { onConflict: "initiative_id,contact_id", ignoreDuplicates: true },
      ),
  );
};

export const updateRecipient = async (
  id: number,
  changes: Partial<Recipient>,
) => {
  check(
    await getSupabaseClient()
      .from("campaign_recipients")
      .update(changes)
      .eq("id", id),
  );
};

export const updateRecipients = async (
  ids: number[],
  changes: Partial<Recipient>,
) => {
  if (ids.length === 0) return;
  check(
    await getSupabaseClient()
      .from("campaign_recipients")
      .update(changes)
      .in("id", ids),
  );
};

export const removeRecipient = async (id: number) => {
  check(
    await getSupabaseClient().from("campaign_recipients").delete().eq("id", id),
  );
};
