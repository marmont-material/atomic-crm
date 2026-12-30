import { useEffect, useState } from "react";
import { loadOpportunities, type Opportunity } from "../pipeline/opportunities";
import {
  listCommitments,
  listRules,
  listSuppliers,
  type Commitment,
  type Supplier,
  type SupplierRule,
} from "./suppliersApi";

type Loaded = {
  suppliers: Supplier[];
  rules: SupplierRule[];
  opportunities: Opportunity[];
  commitments: Commitment[];
};

export const useSupplierWork = () => {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const reload = async () => {
    try {
      const [suppliers, rules, opportunities, commitments] = await Promise.all([
        listSuppliers(),
        listRules(),
        loadOpportunities(),
        listCommitments(),
      ]);
      setData({ suppliers, rules, opportunities, commitments });
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  };
  useEffect(() => {
    reload();
  }, []);
  return { data, error, reload };
};
