import { getSupabaseClient } from "../providers/supabase/supabase";

export type Label = { id: number; name: string; heading_id: number | null };
export type Heading = { id: number; name: string; sort_order: number };
export type LabelOwner = "company" | "contact";
export type AttachedLabel = {
  label_id: number;
  source: "bradley" | "claude";
  confirmed: boolean;
};

const TABLE: Record<LabelOwner, { table: string; key: string }> = {
  company: { table: "company_labels", key: "company_id" },
  contact: { table: "contact_labels", key: "contact_id" },
};

const check = <T>(result: {
  data: T | null;
  error: { message: string } | null;
}): T => {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
};

export const loadLabels = async (): Promise<{
  labels: Label[];
  headings: Heading[];
}> => {
  const supabase = getSupabaseClient();
  const [labels, headings] = await Promise.all([
    supabase.from("labels").select("id,name,heading_id").order("name"),
    supabase
      .from("label_headings")
      .select("id,name,sort_order")
      .order("sort_order"),
  ]);
  return { labels: check(labels) ?? [], headings: check(headings) ?? [] };
};

export const loadAttached = async (
  owner: LabelOwner,
  id: number,
): Promise<AttachedLabel[]> => {
  const { table, key } = TABLE[owner];
  const result = await getSupabaseClient()
    .from(table)
    .select("label_id,source,confirmed")
    .eq(key, id);
  return check(result) ?? [];
};

// Finds a label by name (any case) or creates it.
export const findOrCreateLabel = async (
  name: string,
  labels: Label[],
): Promise<Label> => {
  const clean = name.trim();
  if (!clean) throw new Error("Type a label name first");
  const existing = labels.find(
    (l) => l.name.toLowerCase() === clean.toLowerCase(),
  );
  if (existing) return existing;
  const result = await getSupabaseClient()
    .from("labels")
    .insert({ name: clean })
    .select("id,name,heading_id")
    .single();
  return check(result) as Label;
};

export const attachLabel = async (
  owner: LabelOwner,
  id: number,
  labelId: number,
) => {
  const { table, key } = TABLE[owner];
  check(
    await getSupabaseClient()
      .from(table)
      .upsert({
        [key]: id,
        label_id: labelId,
        source: "bradley",
        confirmed: true,
      }),
  );
};

export const confirmLabel = async (
  owner: LabelOwner,
  id: number,
  labelId: number,
) => {
  const { table, key } = TABLE[owner];
  check(
    await getSupabaseClient()
      .from(table)
      .update({ confirmed: true })
      .eq(key, id)
      .eq("label_id", labelId),
  );
};

export const detachLabel = async (
  owner: LabelOwner,
  id: number,
  labelId: number,
) => {
  const { table, key } = TABLE[owner];
  check(
    await getSupabaseClient()
      .from(table)
      .delete()
      .eq(key, id)
      .eq("label_id", labelId),
  );
};

export const setHeading = async (labelId: number, headingId: number | null) => {
  check(
    await getSupabaseClient()
      .from("labels")
      .update({ heading_id: headingId })
      .eq("id", labelId),
  );
};

export const renameLabel = async (labelId: number, name: string) => {
  check(
    await getSupabaseClient()
      .from("labels")
      .update({ name: name.trim() })
      .eq("id", labelId),
  );
};

export const addHeading = async (name: string, sortOrder: number) => {
  check(
    await getSupabaseClient()
      .from("label_headings")
      .insert({ name: name.trim(), sort_order: sortOrder }),
  );
};

export const setOwnLabelsOnly = async (contactId: number, value: boolean) => {
  check(
    await getSupabaseClient()
      .from("contact_profiles")
      .update({ own_labels_only: value })
      .eq("contact_id", contactId),
  );
};
