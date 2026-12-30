import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Input } from "@/components/ui/input";
import { getSupabaseClient } from "../providers/supabase/supabase";

interface SupplierCompanyLinkProps {
  companyId: number | null;
  onSave: (companyId: number | null) => void;
}

// A supplier can also be a customer (or a buyer for a brand). Linking the
// supplier to its company record lets both sides show on one company page.
export const SupplierCompanyLink = ({
  companyId,
  onSave,
}: SupplierCompanyLinkProps) => {
  const [companies, setCompanies] = useState<{ id: number; name: string }[]>(
    [],
  );
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    getSupabaseClient()
      .from("companies")
      .select("id,name")
      .order("name")
      .range(0, 4999)
      .then(({ data, error: loadError }) => {
        if (loadError) setError(loadError.message);
        const list = (data ?? []) as { id: number; name: string }[];
        setCompanies(list);
        setText(list.find((c) => c.id === companyId)?.name ?? "");
      });
  }, [companyId]);

  const save = () => {
    if (!text.trim()) return onSave(null);
    const match = companies.find(
      (c) => c.name.toLowerCase() === text.trim().toLowerCase(),
    );
    if (!match) return setError("Pick a company from the list");
    setError("");
    onSave(match.id);
  };

  return (
    <label className="block space-y-1 text-sm">
      <span className="text-muted-foreground">
        Their company record (if they're also a customer)
      </span>
      <div className="flex items-center gap-2">
        <Input
          list="supplier-company-options"
          value={text}
          placeholder="e.g. the same company in your companies list"
          aria-describedby="supplier-company-error"
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
        />
        {companyId && (
          <Link
            to={`/companies/${companyId}/show`}
            className="whitespace-nowrap text-sky-700 underline dark:text-sky-300"
          >
            Open
          </Link>
        )}
      </div>
      <datalist id="supplier-company-options">
        {companies.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>
      <span
        id="supplier-company-error"
        aria-live="polite"
        className="text-xs text-red-600"
      >
        {error}
      </span>
    </label>
  );
};
