// Pure logic for the Accounts screen: who may be approached for which supplier,
// and the rows of the Weichert customer tracker export.

export type Engagement = "met" | "in_contact" | "planned" | "contacted";

export type DecisionKind =
  | "ringfenced"
  | "released"
  | "do_not_contact"
  | "coordinate_first"
  | "approved"
  | "preferred_route"
  | "customer_status"
  | "strategic";

export type Company = { id: number; name: string };

export type OrgProfile = {
  company_id: number;
  level: "group" | "brand" | "division";
  parent_company_id: number | null;
  company_type: string | null;
  engagement: Engagement | null;
  report_name: string | null;
  report_position: number | null;
};

export type Supplier = {
  id: number;
  name: string;
  principal: string | null;
  sort_order: number | null;
  active: boolean;
};

export type Decision = {
  id: number;
  scope: string;
  company_id: number | null;
  supplier_id: number | null;
  kind: DecisionKind;
  detail: string | null;
  source: string | null;
  decided_on: string | null;
  verification: "verified" | "inferred";
  ends_on: string | null;
};

// What a cell on the screen shows for one company and one supplier.
export type CellState = "open" | "direct" | "mine" | "check" | "blocked";

export type Cell = {
  state: CellState;
  inheritedFrom: number | null; // group company id, when the rule comes from the group
  decision: Decision | null; // the decision that produced the state
  unconfirmed: boolean;
};

export const ENGAGEMENT_LABELS: Record<Engagement, string> = {
  met: "Met",
  in_contact: "In contact",
  planned: "Planned",
  contacted: "Contacted",
};

export const CELL_LABELS: Record<CellState, string> = {
  open: "Open",
  direct: "Direct",
  mine: "Mine",
  check: "Check first",
  blocked: "Do not contact",
};

// Decision kinds that decide whether a supplier may be offered to a company.
const KIND_TO_STATE: Partial<Record<DecisionKind, CellState>> = {
  ringfenced: "direct",
  released: "open",
  approved: "mine",
  coordinate_first: "check",
  do_not_contact: "blocked",
};

export const STATE_TO_KIND: Record<CellState, DecisionKind> = {
  direct: "ringfenced",
  open: "released",
  mine: "approved",
  check: "coordinate_first",
  blocked: "do_not_contact",
};

export const isActive = (d: Decision, today: string) =>
  d.ends_on === null || d.ends_on > today;

// The decision at one company that applies to a supplier: a rule for that
// supplier beats a rule for all suppliers. A hard block always wins.
const decisionAt = (
  companyId: number,
  supplierId: number,
  decisions: Decision[],
  today: string,
): Decision | null => {
  const here = decisions.filter(
    (d) =>
      d.company_id === companyId &&
      isActive(d, today) &&
      KIND_TO_STATE[d.kind] !== undefined &&
      (d.supplier_id === supplierId || d.supplier_id === null),
  );
  const block = here.find((d) => d.kind === "do_not_contact");
  if (block) return block;
  return (
    here.find((d) => d.supplier_id === supplierId) ??
    here.find((d) => d.supplier_id === null) ??
    null
  );
};

// Most specific level wins: the brand's own decision, otherwise its group's.
// A do-not-contact on the group still blocks every brand below it.
export const cellFor = (
  companyId: number,
  supplierId: number,
  profiles: Map<number, OrgProfile>,
  decisions: Decision[],
  today: string,
): Cell => {
  const own = decisionAt(companyId, supplierId, decisions, today);
  const parentId = profiles.get(companyId)?.parent_company_id ?? null;
  const fromGroup =
    parentId !== null
      ? decisionAt(parentId, supplierId, decisions, today)
      : null;

  const groupBlocks = fromGroup?.kind === "do_not_contact";
  const chosen = groupBlocks ? fromGroup : (own ?? fromGroup);
  if (!chosen) {
    return {
      state: "open",
      inheritedFrom: null,
      decision: null,
      unconfirmed: false,
    };
  }
  return {
    state: KIND_TO_STATE[chosen.kind] ?? "open",
    inheritedFrom: chosen === own ? null : parentId,
    decision: chosen,
    unconfirmed: chosen.verification === "inferred",
  };
};

export type AccountRow = {
  company: Company;
  profile: OrgProfile;
  children: AccountRow[];
};

// Groups with their brands underneath, then brands without a group.
// Mills, agencies seen as suppliers and Weichert itself are left out.
export const buildAccountRows = (
  companies: Company[],
  profiles: OrgProfile[],
  { trackerOnly }: { trackerOnly: boolean },
  decisions: Decision[] = [],
): AccountRow[] => {
  const byId = new Map(companies.map((c) => [c.id, c]));
  const hidden = new Set(["fabric_mill", "other"]);
  const withRules = new Set(decisions.map((d) => d.company_id));
  const relevant = (p: OrgProfile) =>
    !trackerOnly || p.engagement !== null || withRules.has(p.company_id);

  const sortRows = (rows: AccountRow[]) =>
    rows.sort((a, b) => a.company.name.localeCompare(b.company.name));

  const brands = profiles.filter(
    (p) =>
      p.level !== "group" &&
      !hidden.has(p.company_type ?? "") &&
      byId.has(p.company_id),
  );
  const groups = profiles.filter(
    (p) => p.level === "group" && byId.has(p.company_id),
  );

  const groupRows = groups
    .map((g) => ({
      company: byId.get(g.company_id)!,
      profile: g,
      children: sortRows(
        brands
          .filter((b) => b.parent_company_id === g.company_id && relevant(b))
          .map((b) => ({
            company: byId.get(b.company_id)!,
            profile: b,
            children: [],
          })),
      ),
    }))
    .filter(
      (g) => !trackerOnly || g.children.length > 0 || relevant(g.profile),
    );

  const groupIds = new Set(groups.map((g) => g.company_id));
  const loose = brands
    .filter(
      (b) =>
        (b.parent_company_id === null || !groupIds.has(b.parent_company_id)) &&
        relevant(b),
    )
    .map((b) => ({
      company: byId.get(b.company_id)!,
      profile: b,
      children: [],
    }));

  return [...sortRows(groupRows), ...sortRows(loose)];
};

export const matchesSearch = (row: AccountRow, term: string): boolean => {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return (
    row.company.name.toLowerCase().includes(t) ||
    row.children.some((c) => c.company.name.toLowerCase().includes(t))
  );
};

// Suppliers shown as columns: active ones, in their set order, then by name.
export const supplierColumns = (suppliers: Supplier[]): Supplier[] =>
  suppliers
    .filter((s) => s.active)
    .sort(
      (a, b) =>
        (a.sort_order ?? 999) - (b.sort_order ?? 999) ||
        a.name.localeCompare(b.name),
    );

// ---------------------------------------------------------------------------
// Weichert customer tracker export (company level only)
// ---------------------------------------------------------------------------

export const TRACKER_LEGEND =
  "Status since joining Weichert (Oct 2026): Met = meeting held / in development · " +
  "In contact = two-way conversation, no meeting yet · Planned = considered approach scheduled · " +
  "Contacted = approached · DIRECT = supplier handles the account";

const reportName = (
  company: Company,
  profile: OrgProfile,
  byId: Map<number, Company>,
) => {
  if (profile.report_name) return profile.report_name;
  const parent =
    profile.parent_company_id !== null
      ? byId.get(profile.parent_company_id)
      : undefined;
  return parent && !company.name.includes("(")
    ? `${company.name} (${parent.name})`
    : company.name;
};

export const buildTrackerRows = (
  companies: Company[],
  profiles: OrgProfile[],
  suppliers: Supplier[],
  decisions: Decision[],
  today: string,
): { header: string[]; rows: string[][] } => {
  const byId = new Map(companies.map((c) => [c.id, c]));
  const profileMap = new Map(profiles.map((p) => [p.company_id, p]));
  const weichert = supplierColumns(suppliers).filter(
    (s) => s.principal === "Weichert",
  );

  const onTracker = profiles
    .filter(
      (p) =>
        p.engagement !== null && p.level !== "group" && byId.has(p.company_id),
    )
    .sort(
      (a, b) =>
        (a.report_position ?? 9999) - (b.report_position ?? 9999) ||
        byId
          .get(a.company_id)!
          .name.localeCompare(byId.get(b.company_id)!.name),
    );

  const rows = onTracker.map((p) => {
    const company = byId.get(p.company_id)!;
    return [
      reportName(company, p, byId),
      ENGAGEMENT_LABELS[p.engagement as Engagement],
      ...weichert.map((s) =>
        cellFor(p.company_id, s.id, profileMap, decisions, today).state ===
        "direct"
          ? "DIRECT"
          : "",
      ),
    ];
  });

  return {
    header: ["Customers", "Status", ...weichert.map((s) => s.name)],
    rows,
  };
};
