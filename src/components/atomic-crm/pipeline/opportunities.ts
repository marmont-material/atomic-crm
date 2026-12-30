// An opportunity card is one supplier against one brand enquiry (or a sourcing
// request with no supplier yet). Tables: enquiry_groups (brand, season) ->
// enquiries (what) -> supplier_candidates (supplier, stage, next step).
import { getSupabaseClient } from "../providers/supabase/supabase";

export type Stage = {
  code: string;
  label: string;
  sort_order: number;
  is_terminal: boolean;
};

export type OpportunityContact = { contact_id: number; role: string | null };

export type Opportunity = {
  id: number;
  enquiry_id: number;
  group_id: number;
  company_id: number;
  company_name: string;
  kind: "product" | "sourcing_request";
  what: string;
  description: string | null;
  season: string | null;
  supplier_id: number | null;
  supplier_name: string | null;
  stage_code: string;
  next_step: string | null;
  next_due: string | null;
  size_note: string | null;
  notes: string | null;
  updated_at: string;
  contacts: OpportunityContact[];
};

export const ROLES = [
  "buyer",
  "product developer",
  "technical",
  "decision maker",
  "designer",
];

type Row = Record<string, unknown>;

const fetch = async (
  table: string,
  columns: string,
  filter?: (q: any) => any,
): Promise<Row[]> => {
  let query = getSupabaseClient().from(table).select(columns);
  if (filter) query = filter(query);
  const { data, error } = await query.range(0, 9999);
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as unknown as Row[];
};

const check = <T>(result: {
  data: T | null;
  error: { message: string } | null;
}): T => {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
};

export const loadStages = async (): Promise<Stage[]> =>
  (
    await fetch(
      "stage_definitions",
      "code,label,sort_order,is_terminal,active,pipeline",
      (q) => q.eq("pipeline", "supplier_candidate"),
    )
  )
    .filter((s) => s.active !== false)
    .map((s) => ({
      code: String(s.code),
      label: String(s.label),
      sort_order: Number(s.sort_order),
      is_terminal: Boolean(s.is_terminal),
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

export const loadOpportunities = async (): Promise<Opportunity[]> => {
  const [candidates, enquiries, groups, links, companies, suppliers] =
    await Promise.all([
      fetch(
        "supplier_candidates",
        "id,enquiry_id,supplier_id,stage_code,next_step,next_due,size_note,notes,updated_at",
      ),
      fetch("enquiries", "id,enquiry_group_id,product,description,kind"),
      fetch("enquiry_groups", "id,company_id,name,season"),
      fetch("enquiry_contacts", "enquiry_id,contact_id,role"),
      fetch("companies", "id,name"),
      fetch("suppliers", "id,name"),
    ]);
  const byId = <T extends Row>(rows: T[]) =>
    new Map(rows.map((r) => [Number(r.id), r]));
  const enquiryBy = byId(enquiries);
  const groupBy = byId(groups);
  const companyBy = byId(companies);
  const supplierBy = byId(suppliers);
  return candidates.flatMap((c) => {
    const enquiry = enquiryBy.get(Number(c.enquiry_id));
    const group = enquiry && groupBy.get(Number(enquiry.enquiry_group_id));
    if (!enquiry || !group) return [];
    const supplierId = c.supplier_id ? Number(c.supplier_id) : null;
    return [
      {
        id: Number(c.id),
        enquiry_id: Number(enquiry.id),
        group_id: Number(group.id),
        company_id: Number(group.company_id),
        company_name: String(
          companyBy.get(Number(group.company_id))?.name ?? "Unknown",
        ),
        kind:
          enquiry.kind === "sourcing_request" ? "sourcing_request" : "product",
        what: String(enquiry.product),
        description: (enquiry.description as string) ?? null,
        season: (group.season as string) ?? null,
        supplier_id: supplierId,
        supplier_name: supplierId
          ? String(supplierBy.get(supplierId)?.name ?? "")
          : null,
        stage_code: String(c.stage_code),
        next_step: (c.next_step as string) ?? null,
        next_due: (c.next_due as string) ?? null,
        size_note: (c.size_note as string) ?? null,
        notes: (c.notes as string) ?? null,
        updated_at: String(c.updated_at),
        contacts: links
          .filter((l) => Number(l.enquiry_id) === Number(enquiry.id))
          .map((l) => ({
            contact_id: Number(l.contact_id),
            role: (l.role as string) ?? null,
          })),
      },
    ];
  });
};

export type NewOpportunity = {
  company_id: number;
  kind: "product" | "sourcing_request";
  what: string;
  season: string;
  supplier_id: number | null;
  stage_code: string;
  next_step: string;
  next_due: string;
  size_note: string;
  contacts: OpportunityContact[];
};

export const createOpportunity = async (o: NewOpportunity) => {
  const supabase = getSupabaseClient();
  const groupName = o.season.trim() || "General";
  const existing = await fetch("enquiry_groups", "id,name,status", (q) =>
    q.eq("company_id", o.company_id).eq("name", groupName),
  );
  const groupId = existing.length
    ? Number(existing[0].id)
    : Number(
        (
          check(
            await supabase
              .from("enquiry_groups")
              .insert({
                company_id: o.company_id,
                name: groupName,
                season: o.season.trim() || null,
              })
              .select("id")
              .single(),
          ) as Row
        ).id,
      );
  const enquiry = check(
    await supabase
      .from("enquiries")
      .insert({
        enquiry_group_id: groupId,
        product: o.what.trim(),
        kind: o.kind,
      })
      .select("id")
      .single(),
  ) as Row;
  check(
    await supabase.from("supplier_candidates").insert({
      enquiry_id: enquiry.id,
      supplier_id: o.supplier_id,
      stage_code: o.stage_code,
      next_step: o.next_step.trim() || null,
      next_due: o.next_due || null,
      size_note: o.size_note.trim() || null,
    }),
  );
  if (o.contacts.length > 0)
    check(
      await supabase.from("enquiry_contacts").insert(
        o.contacts.map((c) => ({
          enquiry_id: enquiry.id,
          contact_id: c.contact_id,
          role: c.role,
        })),
      ),
    );
};

// Another supplier against the same enquiry: its own card and stage.
export const addSupplierToEnquiry = async (
  enquiryId: number,
  supplierId: number,
) => {
  check(
    await getSupabaseClient().from("supplier_candidates").insert({
      enquiry_id: enquiryId,
      supplier_id: supplierId,
      stage_code: "enquiry",
    }),
  );
};

export const updateCard = async (
  id: number,
  changes: Partial<
    Pick<
      Opportunity,
      | "stage_code"
      | "next_step"
      | "next_due"
      | "size_note"
      | "notes"
      | "supplier_id"
    >
  >,
) => {
  check(
    await getSupabaseClient()
      .from("supplier_candidates")
      .update(changes)
      .eq("id", id),
  );
};

export const updateEnquiry = async (
  id: number,
  changes: { product?: string; description?: string | null },
) => {
  check(
    await getSupabaseClient().from("enquiries").update(changes).eq("id", id),
  );
};

export const setEnquiryContacts = async (
  enquiryId: number,
  contacts: OpportunityContact[],
) => {
  const supabase = getSupabaseClient();
  check(
    await supabase
      .from("enquiry_contacts")
      .delete()
      .eq("enquiry_id", enquiryId),
  );
  if (contacts.length > 0)
    check(
      await supabase.from("enquiry_contacts").insert(
        contacts.map((c) => ({
          enquiry_id: enquiryId,
          contact_id: c.contact_id,
          role: c.role,
        })),
      ),
    );
};

export const isOverdue = (o: Opportunity, today: Date = new Date()) =>
  !!o.next_due && new Date(o.next_due) < new Date(today.toDateString());

export const needsNextStep = (o: Opportunity, stages: Stage[]) =>
  !o.next_step && !stages.find((s) => s.code === o.stage_code)?.is_terminal;
