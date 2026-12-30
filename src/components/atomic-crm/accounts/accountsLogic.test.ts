import { describe, expect, it } from "vitest";
import {
  buildAccountRows,
  buildTrackerRows,
  cellFor,
  type Company,
  type Decision,
  type OrgProfile,
  type Supplier,
} from "./accountsLogic";

const TODAY = "2026-12-11";

const profile = (
  over: Partial<OrgProfile> & { company_id: number },
): OrgProfile => ({
  level: "brand",
  parent_company_id: null,
  company_type: "brand",
  engagement: null,
  report_name: null,
  report_position: null,
  ...over,
});

let nextId = 1;
const decision = (over: Partial<Decision>): Decision => ({
  id: nextId++,
  scope: "brand",
  company_id: null,
  supplier_id: null,
  kind: "ringfenced",
  detail: null,
  source: null,
  decided_on: "2026-11-23",
  verification: "verified",
  ends_on: null,
  ...over,
});

// Pentland (group 1) with Berghaus (2); NEXT (3) stands alone.
const companies: Company[] = [
  { id: 1, name: "Pentland Group" },
  { id: 2, name: "Berghaus" },
  { id: 3, name: "NEXT" },
  { id: 4, name: "Flytec" },
];
const profiles = [
  profile({ company_id: 1, level: "group" }),
  profile({
    company_id: 2,
    parent_company_id: 1,
    engagement: "met",
    report_position: 2,
  }),
  profile({ company_id: 3, engagement: "met", report_position: 1 }),
  profile({ company_id: 4, company_type: "fabric_mill" }),
];
const profileMap = new Map(profiles.map((p) => [p.company_id, p]));
const UNITEX = 1;
const FLYTEC = 2;
const GRAND = 9;

describe("cellFor", () => {
  it("shows a supplier as open when no rule applies", () => {
    expect(cellFor(3, FLYTEC, profileMap, [], TODAY).state).toBe("open");
  });

  it("applies a group ringfence to every brand in the group", () => {
    const rules = [
      decision({ scope: "group", company_id: 1, supplier_id: GRAND }),
    ];

    const cell = cellFor(2, GRAND, profileMap, rules, TODAY);

    expect(cell.state).toBe("direct");
    expect(cell.inheritedFrom).toBe(1);
  });

  it("lets a brand-level release override its group's ringfence", () => {
    const rules = [
      decision({ scope: "group", company_id: 1, supplier_id: GRAND }),
      decision({ company_id: 2, supplier_id: GRAND, kind: "released" }),
    ];

    expect(cellFor(2, GRAND, profileMap, rules, TODAY).state).toBe("open");
  });

  it("keeps a group do-not-contact even when the brand is approved", () => {
    const rules = [
      decision({ scope: "group", company_id: 1, kind: "do_not_contact" }),
      decision({ company_id: 2, supplier_id: UNITEX, kind: "approved" }),
    ];

    expect(cellFor(2, UNITEX, profileMap, rules, TODAY).state).toBe("blocked");
  });

  it("prefers a rule for the supplier over a rule for all suppliers", () => {
    const rules = [
      decision({
        company_id: 3,
        supplier_id: null,
        kind: "coordinate_first",
        verification: "inferred",
      }),
      decision({ company_id: 3, supplier_id: FLYTEC, kind: "approved" }),
    ];

    expect(cellFor(3, FLYTEC, profileMap, rules, TODAY).state).toBe("mine");
    const other = cellFor(3, UNITEX, profileMap, rules, TODAY);
    expect(other.state).toBe("check");
    expect(other.unconfirmed).toBe(true);
  });

  it("ignores a rule that has ended", () => {
    const rules = [
      decision({ company_id: 3, supplier_id: UNITEX, ends_on: "2026-12-01" }),
    ];

    expect(cellFor(3, UNITEX, profileMap, rules, TODAY).state).toBe("open");
  });

  it("ignores decisions that are not about approaching a supplier", () => {
    const rules = [decision({ company_id: 3, kind: "preferred_route" })];

    expect(cellFor(3, UNITEX, profileMap, rules, TODAY).state).toBe("open");
  });
});

describe("buildAccountRows", () => {
  it("nests brands under their group and leaves mills out", () => {
    const rows = buildAccountRows(companies, profiles, { trackerOnly: false });

    expect(rows.map((r) => r.company.name)).toEqual(["Pentland Group", "NEXT"]);
    expect(rows[0].children.map((c) => c.company.name)).toEqual(["Berghaus"]);
  });

  it("shows only tracker accounts when asked", () => {
    const extra = [...profiles, profile({ company_id: 5 })];
    const rows = buildAccountRows(
      [...companies, { id: 5, name: "Quiet Brand" }],
      extra,
      { trackerOnly: true },
    );

    expect(rows.map((r) => r.company.name)).not.toContain("Quiet Brand");
  });
});

describe("buildTrackerRows", () => {
  const suppliers: Supplier[] = [
    {
      id: UNITEX,
      name: "Unitex",
      principal: "Weichert",
      sort_order: 2,
      active: true,
    },
    {
      id: FLYTEC,
      name: "Flytec",
      principal: "Weichert",
      sort_order: 1,
      active: true,
    },
    {
      id: GRAND,
      name: "Grand Textile VN",
      principal: "Weichert",
      sort_order: 4,
      active: true,
    },
    {
      id: 20,
      name: "Supplier R",
      principal: null,
      sort_order: null,
      active: true,
    },
  ];

  it("lists Weichert suppliers in tracker order and marks group ringfences DIRECT", () => {
    const rules = [
      decision({ scope: "group", company_id: 1, supplier_id: GRAND }),
      decision({ company_id: 3, supplier_id: UNITEX }),
    ];

    const { header, rows } = buildTrackerRows(
      companies,
      profiles,
      suppliers,
      rules,
      TODAY,
    );

    expect(header).toEqual([
      "Customers",
      "Status",
      "Flytec",
      "Unitex",
      "Grand Textile VN",
    ]);
    expect(rows).toEqual([
      ["NEXT", "Met", "", "DIRECT", ""],
      ["Berghaus (Pentland Group)", "Met", "", "", "DIRECT"],
    ]);
  });
});
