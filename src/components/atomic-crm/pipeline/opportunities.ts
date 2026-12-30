// An opportunity is a programme or theme (e.g. AW27 high-stretch soft
// interlocks) for a buyer, sometimes on behalf of a brand. It holds the offers
// and splits into lines as it develops: a fabric or product, each with its own
// supplier and stage. Tables: enquiry_groups (the opportunity) -> enquiries
// (what a line is) -> supplier_candidates (supplier, stage, next step).
import { getSupabaseClient } from "../providers/supabase/supabase";

export type Stage = {
  code: string;
  label: string;
  sort_order: number;
  is_terminal: boolean;
};

export type Person = { contact_id: number; role: string | null };

export type Line = {
  id: number;
  enquiry_id: number;
  what: string;
  kind: "product" | "sourcing_request";
  supplier_id: number | null;
  supplier_name: string | null;
  stage_code: string;
  next_step: string | null;
  next_due: string | null;
  size_note: string | null;
  notes: string | null;
};

export type Programme = {
  id: number;
  company_id: number;
  company_name: string;
  for_company_id: number | null;
  for_company_name: string | null;
  name: string;
  season: string | null;
  status: "open" | "won" | "lost" | "parked";
  next_step: string | null;
  next_due: string | null;
  notes: string | null;
  external_link: string | null;
  people: Person[];
  lines: Line[];
};

// A line seen with its opportunity, e.g. for a supplier's page.
export type LineWithProgramme = Line & { programme: Programme };

export const ROLES = [
  "buyer",
  "product developer",
  "technical",
  "decision maker",
  "designer",
];

export const STATUS_LABELS: Record<Programme["status"], string> = {
  open: "Open",
  won: "Won",
  lost: "Lost",
  parked: "Parked",
};

type Row = Record<string, unknown>;

const fetchRows = async (
  table: string,
  columns: string,
  eq?: [string, unknown],
): Promise<Row[]> => {
  let query = getSupabaseClient().from(table).select(columns);
  if (eq) query = query.eq(eq[0], eq[1]);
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

const str = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;

export const loadStages = async (): Promise<Stage[]> =>
  (
    await fetchRows(
      "stage_definitions",
      "code,label,sort_order,is_terminal,active,pipeline",
      ["pipeline", "supplier_candidate"],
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

export const loadProgrammes = async (): Promise<Programme[]> => {
  const [groups, enquiries, candidates, people, companies, suppliers] =
    await Promise.all([
      fetchRows(
        "enquiry_groups",
        "id,company_id,for_company_id,name,season,status,next_step,next_due,notes,external_link",
      ),
      fetchRows("enquiries", "id,enquiry_group_id,product,kind"),
      fetchRows(
        "supplier_candidates",
        "id,enquiry_id,supplier_id,stage_code,next_step,next_due,size_note,notes",
      ),
      fetchRows("enquiry_group_contacts", "enquiry_group_id,contact_id,role"),
      fetchRows("companies", "id,name"),
      fetchRows("suppliers", "id,name"),
    ]);
  const companyName = new Map(
    companies.map((c) => [Number(c.id), String(c.name)]),
  );
  const supplierName = new Map(
    suppliers.map((s) => [Number(s.id), String(s.name)]),
  );
  const enquiryBy = new Map(enquiries.map((e) => [Number(e.id), e]));
  const linesByGroup = new Map<number, Line[]>();
  for (const c of candidates) {
    const enquiry = enquiryBy.get(Number(c.enquiry_id));
    if (!enquiry) continue;
    const supplierId = c.supplier_id ? Number(c.supplier_id) : null;
    const line: Line = {
      id: Number(c.id),
      enquiry_id: Number(enquiry.id),
      what: String(enquiry.product),
      kind:
        enquiry.kind === "sourcing_request" ? "sourcing_request" : "product",
      supplier_id: supplierId,
      supplier_name: supplierId ? (supplierName.get(supplierId) ?? null) : null,
      stage_code: String(c.stage_code),
      next_step: str(c.next_step),
      next_due: str(c.next_due),
      size_note: str(c.size_note),
      notes: str(c.notes),
    };
    const groupId = Number(enquiry.enquiry_group_id);
    linesByGroup.set(groupId, [...(linesByGroup.get(groupId) ?? []), line]);
  }
  return groups.map((g) => {
    const id = Number(g.id);
    const forId = g.for_company_id ? Number(g.for_company_id) : null;
    return {
      id,
      company_id: Number(g.company_id),
      company_name: companyName.get(Number(g.company_id)) ?? "Unknown",
      for_company_id: forId,
      for_company_name: forId ? (companyName.get(forId) ?? null) : null,
      name: String(g.name),
      season: str(g.season),
      status: (["open", "won", "lost", "parked"].includes(String(g.status))
        ? g.status
        : "open") as Programme["status"],
      next_step: str(g.next_step),
      next_due: str(g.next_due),
      notes: str(g.notes),
      external_link: str(g.external_link),
      people: people
        .filter((p) => Number(p.enquiry_group_id) === id)
        .map((p) => ({ contact_id: Number(p.contact_id), role: str(p.role) })),
      lines: linesByGroup.get(id) ?? [],
    };
  });
};

export const flattenLines = (programmes: Programme[]): LineWithProgramme[] =>
  programmes.flatMap((p) => p.lines.map((l) => ({ ...l, programme: p })));

// The opportunity's stage follows its most advanced line that isn't dropped.
export const programmeStage = (p: Programme, stages: Stage[]): string => {
  if (p.lines.length === 0) return "enquiry";
  const order = (code: string) =>
    stages.find((s) => s.code === code)?.sort_order ?? 0;
  const live = p.lines.filter((l) => l.stage_code !== "dropped");
  if (live.length === 0) return "dropped";
  return live.reduce((best, l) =>
    order(l.stage_code) > order(best.stage_code) ? l : best,
  ).stage_code;
};

// The next thing to do: the opportunity's own next step, or its earliest line's.
export const programmeNext = (
  p: Programme,
): { step: string | null; due: string | null } => {
  const steps = [
    { step: p.next_step, due: p.next_due },
    ...p.lines
      .filter((l) => l.stage_code !== "dropped")
      .map((l) => ({ step: l.next_step, due: l.next_due })),
  ].filter((x) => x.step);
  if (steps.length === 0) return { step: null, due: null };
  return steps.sort((a, b) =>
    (a.due ?? "9999").localeCompare(b.due ?? "9999"),
  )[0];
};

export const isLate = (due: string | null, today: Date = new Date()) =>
  !!due && new Date(due) < new Date(today.toDateString());

export type NewProgramme = {
  company_id: number;
  for_company_id: number | null;
  name: string;
  season: string;
  next_step: string;
  next_due: string;
  external_link: string;
  people: Person[];
};

export const createProgramme = async (p: NewProgramme): Promise<number> => {
  const group = check(
    await getSupabaseClient()
      .from("enquiry_groups")
      .insert({
        company_id: p.company_id,
        for_company_id: p.for_company_id,
        name: p.name.trim(),
        season: p.season.trim() || null,
        next_step: p.next_step.trim() || null,
        next_due: p.next_due || null,
        external_link: p.external_link.trim() || null,
      })
      .select("id")
      .single(),
  ) as Row;
  const id = Number(group.id);
  await setPeople(id, p.people);
  return id;
};

export const updateProgramme = async (
  id: number,
  changes: Partial<
    Pick<
      Programme,
      | "for_company_id"
      | "name"
      | "season"
      | "status"
      | "next_step"
      | "next_due"
      | "notes"
      | "external_link"
    >
  >,
) => {
  check(
    await getSupabaseClient()
      .from("enquiry_groups")
      .update(changes)
      .eq("id", id),
  );
};

export const setPeople = async (groupId: number, people: Person[]) => {
  const supabase = getSupabaseClient();
  check(
    await supabase
      .from("enquiry_group_contacts")
      .delete()
      .eq("enquiry_group_id", groupId),
  );
  if (people.length > 0)
    check(
      await supabase.from("enquiry_group_contacts").insert(
        people.map((p) => ({
          enquiry_group_id: groupId,
          contact_id: p.contact_id,
          role: p.role,
        })),
      ),
    );
};

export type NewLine = {
  what: string;
  kind: Line["kind"];
  supplier_id: number | null;
  stage_code: string;
};

export const addLine = async (groupId: number, line: NewLine) => {
  const supabase = getSupabaseClient();
  const enquiry = check(
    await supabase
      .from("enquiries")
      .insert({
        enquiry_group_id: groupId,
        product: line.what.trim(),
        kind: line.kind,
      })
      .select("id")
      .single(),
  ) as Row;
  check(
    await supabase.from("supplier_candidates").insert({
      enquiry_id: enquiry.id,
      supplier_id: line.supplier_id,
      stage_code: line.stage_code,
    }),
  );
};

export const updateLine = async (
  line: Line,
  changes: Partial<
    Pick<
      Line,
      | "what"
      | "supplier_id"
      | "stage_code"
      | "next_step"
      | "next_due"
      | "size_note"
      | "notes"
    >
  >,
) => {
  const { what, ...candidate } = changes;
  if (what !== undefined && what.trim() && what !== line.what)
    check(
      await getSupabaseClient()
        .from("enquiries")
        .update({ product: what.trim() })
        .eq("id", line.enquiry_id),
    );
  if (Object.keys(candidate).length > 0)
    check(
      await getSupabaseClient()
        .from("supplier_candidates")
        .update(candidate)
        .eq("id", line.id),
    );
};
