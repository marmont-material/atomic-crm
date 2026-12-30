import type { CampaignCompany, SupplierRuleHit } from "./campaignLogic";
import {
  rulesFor,
  type Supplier,
  type SupplierRule,
} from "../suppliers/suppliersApi";

const STRENGTH: Record<string, number> = {
  protected: 2,
  restricted_pending: 1,
  allowed: 0,
};

// The strongest rule per company for the campaign's supplier. "Allowed" releases.
export const buildRuleMap = (
  companies: Map<number, CampaignCompany>,
  rules: SupplierRule[],
  supplier: Supplier | undefined,
): Map<number, SupplierRuleHit> => {
  const map = new Map<number, SupplierRuleHit>();
  if (!supplier) return map;
  for (const company of companies.values()) {
    const hits = rulesFor(rules, company.name, supplier.id);
    if (
      hits.length === 0 ||
      hits.some((h) => h.rule === "allowed" && h.supplier_id === supplier.id)
    )
      continue;
    const strongest = hits.reduce((a, b) =>
      (STRENGTH[b.rule] ?? 0) > (STRENGTH[a.rule] ?? 0) ? b : a,
    );
    if (strongest.rule !== "allowed")
      map.set(company.id, { rule: strongest.rule, supplier: supplier.name });
  }
  return map;
};
