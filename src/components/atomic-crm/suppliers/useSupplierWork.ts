import { useEffect, useState } from "react";
import {
  flattenLines,
  loadProgrammes,
  type LineWithProgramme,
} from "../pipeline/opportunities";

export type SupplierLine = LineWithProgramme & {
  company_id: number;
  company_name: string;
};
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
  opportunities: SupplierLine[];
  commitments: Commitment[];
};

export const useSupplierWork = () => {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const reload = async () => {
    try {
      const [suppliers, rules, programmes, commitments] = await Promise.all([
        listSuppliers(),
        listRules(),
        loadProgrammes(),
        listCommitments(),
      ]);
      const opportunities = flattenLines(programmes).map((l) => ({
        ...l,
        company_id: l.programme.company_id,
        company_name: l.programme.for_company_name
          ? `${l.programme.company_name} for ${l.programme.for_company_name}`
          : l.programme.company_name,
      }));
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
