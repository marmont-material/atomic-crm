import { useEffect, useState } from "react";
import { getSupabaseClient } from "../providers/supabase/supabase";

const DEFAULT_STALE_MONTHS = 9;
let staleMonthsCache: number | null = null;

const loadStaleMonths = async (): Promise<number> => {
  try {
    const { data } = await getSupabaseClient()
      .from("rule_settings")
      .select("value")
      .eq("key", "stale_after_months")
      .maybeSingle();
    return typeof data?.value === "number" ? data.value : DEFAULT_STALE_MONTHS;
  } catch {
    // No database to ask (demo mode, tests): use the agreed default.
    return DEFAULT_STALE_MONTHS;
  }
};

// The stale rule lives in rule_settings so it can change without code.
export const useStaleMonths = (): number => {
  const [months, setMonths] = useState(
    staleMonthsCache ?? DEFAULT_STALE_MONTHS,
  );
  useEffect(() => {
    if (staleMonthsCache !== null) return;
    let live = true;
    loadStaleMonths().then((value) => {
      staleMonthsCache = value;
      if (live) setMonths(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return months;
};
