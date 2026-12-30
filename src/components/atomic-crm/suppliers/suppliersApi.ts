import { getSupabaseClient } from "../providers/supabase/supabase";

export type Supplier = {
  id: number;
  name: string;
  supplier_type: string | null;
  principal: string | null;
  territories: string[] | null;
  markets: string | null;
  products: string | null;
  notes: string | null;
  active: boolean;
  company_id: number | null;
};

export type SupplierRule = {
  id: number;
  supplier_id: number | null;
  company: string;
  rule: string;
  reason: string | null;
};

export type Commitment = {
  id: number;
  title: string;
  direction: string | null;
  band: number | null;
  supplier_id: number | null;
  company_id: number | null;
  due_on: string | null;
  status: string;
  notes: string | null;
};

export const RULE_LABELS: Record<string, string> = {
  protected: "Ringfenced: the supplier handles them directly",
  restricted_pending: "On hold: waiting for a decision",
  allowed: "Released: you may approach them",
};

const check = <T>(result: {
  data: T | null;
  error: { message: string } | null;
}): T => {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
};

const COLUMNS =
  "id,name,supplier_type,principal,territories,markets,products,notes,active,company_id";

export const listSuppliers = async (): Promise<Supplier[]> =>
  check(
    await getSupabaseClient()
      .from("suppliers")
      .select(COLUMNS)
      .order("sort_order")
      .order("name"),
  ) ?? [];

export const getSupplier = async (id: number): Promise<Supplier> =>
  check(
    await getSupabaseClient()
      .from("suppliers")
      .select(COLUMNS)
      .eq("id", id)
      .single(),
  ) as Supplier;

export const updateSupplier = async (
  id: number,
  changes: Partial<Supplier>,
) => {
  check(
    await getSupabaseClient().from("suppliers").update(changes).eq("id", id),
  );
};

export const listRules = async (): Promise<SupplierRule[]> =>
  check(
    await getSupabaseClient()
      .from("supplier_rules")
      .select("id,supplier_id,company,rule,reason")
      .order("company"),
  ) ?? [];

export const addRule = async (rule: Omit<SupplierRule, "id">) => {
  check(
    await getSupabaseClient()
      .from("supplier_rules")
      .insert({ ...rule, source: "app" }),
  );
};

export const removeRule = async (id: number) => {
  check(await getSupabaseClient().from("supplier_rules").delete().eq("id", id));
};

export const listCommitments = async (): Promise<Commitment[]> =>
  check(
    await getSupabaseClient()
      .from("commitments")
      .select(
        "id,title,direction,band,supplier_id,company_id,due_on,status,notes",
      )
      .order("due_on", { ascending: true }),
  ) ?? [];

export const addCommitment = async (
  c: Pick<Commitment, "title" | "supplier_id" | "due_on" | "direction">,
) => {
  check(
    await getSupabaseClient()
      .from("commitments")
      .insert({ ...c, band: 1, status: "open" }),
  );
};

export const setCommitmentStatus = async (id: number, status: string) => {
  check(
    await getSupabaseClient()
      .from("commitments")
      .update({ status })
      .eq("id", id),
  );
};

// Which rules apply to a company for one supplier. A rule with no supplier applies to all.
export const rulesFor = (
  rules: SupplierRule[],
  companyName: string,
  supplierId: number | null,
) =>
  rules.filter(
    (r) =>
      r.company.trim().toLowerCase() === companyName.trim().toLowerCase() &&
      (r.supplier_id === null ||
        supplierId === null ||
        r.supplier_id === supplierId),
  );
