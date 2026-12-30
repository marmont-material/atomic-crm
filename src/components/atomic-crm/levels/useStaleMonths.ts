import { useEffect, useState } from "react";
import { getSupabaseClient } from "../providers/supabase/supabase";

let staleMonthsCache: number | null = null;

// The stale rule lives in rule_settings so it can change without code.
export const useStaleMonths = (): number => {
  const [months, setMonths] = useState(staleMonthsCache ?? 9);
  useEffect(() => {
    if (staleMonthsCache !== null) return;
    getSupabaseClient()
      .from("rule_settings")
      .select("value")
      .eq("key", "stale_after_months")
      .maybeSingle()
      .then(({ data }) => {
        const value = typeof data?.value === "number" ? data.value : 9;
        staleMonthsCache = value;
        setMonths(value);
      });
  }, []);
  return months;
};
