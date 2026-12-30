import { Link } from "react-router";
import { Factory } from "lucide-react";
import type { Supplier } from "./suppliersApi";
import { useSupplierWork } from "./useSupplierWork";
import { territoryLabel } from "./territory";

// Suppliers: one card each, showing what's live before any settings.
export const SuppliersPage = () => {
  const { data, error } = useSupplierWork();
  const grouped = new Map<string, Supplier[]>();
  for (const s of data?.suppliers ?? []) {
    const key = s.principal ?? "Direct";
    grouped.set(key, [...(grouped.get(key) ?? []), s]);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Suppliers</h1>
        <p className="text-sm text-muted-foreground">
          What's live for each supplier, their remit and the accounts they keep
          for themselves.
        </p>
      </div>
      <p aria-live="polite" className="text-sm text-red-600">
        {error}
      </p>
      {!data && !error && <p className="text-muted-foreground">Loading...</p>}
      {[...grouped.entries()].map(([principal, suppliers]) => (
        <section key={principal} className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            {principal === "Direct" ? "Direct" : `Through ${principal}`}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((s) => {
              const live = data!.opportunities.filter(
                (o) =>
                  o.supplier_id === s.id &&
                  !["order", "dropped"].includes(o.stage_code),
              ).length;
              const due = data!.commitments.filter(
                (c) => c.supplier_id === s.id && c.status === "open",
              ).length;
              const fenced = data!.rules.filter(
                (r) => r.supplier_id === s.id && r.rule === "protected",
              ).length;
              return (
                <Link
                  key={s.id}
                  to={`/suppliers/${s.id}`}
                  className="space-y-3 rounded-xl border p-4 transition-colors hover:bg-muted"
                >
                  <div className="flex items-center gap-2">
                    <Factory className="h-5 w-5 text-muted-foreground" />
                    <span className="text-lg font-medium">{s.name}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <Stat value={live} label="live opportunities" />
                    <Stat value={due} label="deliverables open" />
                    <Stat value={fenced} label="ringfenced" />
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Remit: {territoryLabel(s.territories)}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className="rounded-lg bg-muted p-2">
    <div className="text-xl font-semibold">{value}</div>
    <div className="text-[11px] leading-tight text-muted-foreground">
      {label}
    </div>
  </div>
);

SuppliersPage.path = "/suppliers";
