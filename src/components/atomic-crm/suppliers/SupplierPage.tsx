import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { isLate } from "../pipeline/opportunities";
import { useSupplierWork } from "./useSupplierWork";
import {
  RULE_LABELS,
  addCommitment,
  addRule,
  removeRule,
  setCommitmentStatus,
  updateSupplier,
} from "./suppliersApi";
import { TERRITORY_CODES } from "./territory";
import { SupplierCompanyLink } from "./SupplierCompanyLink";

const STAGE_TEXT: Record<string, string> = {
  enquiry: "Enquiry",
  samples_requested: "Samples requested",
  samples_sent: "Samples sent",
  delivered: "Delivered",
  feedback: "Feedback",
  development: "Development",
  quote: "Quote",
  order: "Order",
  dropped: "Dropped",
};

export const SupplierPage = () => {
  const { id } = useParams();
  const supplierId = Number(id);
  const { data, error, reload } = useSupplierWork();
  const [message, setMessage] = useState("");
  const [deliverable, setDeliverable] = useState({ title: "", due_on: "" });
  const [fence, setFence] = useState({
    company: "",
    rule: "protected",
    reason: "",
  });

  const supplier = data?.suppliers.find((s) => s.id === supplierId);

  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      setMessage(done);
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save");
    }
  };

  if (!data)
    return <p className="p-4 text-muted-foreground">{error || "Loading..."}</p>;
  if (!supplier) return <p className="p-4">Supplier not found.</p>;

  const opportunities = data.opportunities
    .filter((o) => o.supplier_id === supplierId && o.stage_code !== "dropped")
    .sort((a, b) => (a.next_due ?? "9999").localeCompare(b.next_due ?? "9999"));
  const commitments = data.commitments.filter(
    (c) => c.supplier_id === supplierId && c.status === "open",
  );
  const rules = data.rules.filter(
    (r) => r.supplier_id === supplierId || r.supplier_id === null,
  );
  const codes = supplier.territories ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4">
      <Link
        to="/suppliers"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> All suppliers
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">{supplier.name}</h1>
        <p className="text-sm text-muted-foreground">
          {[
            supplier.supplier_type,
            supplier.principal && `through ${supplier.principal}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <p
        aria-live="polite"
        aria-atomic="true"
        className="text-sm text-muted-foreground"
      >
        {message}
      </p>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">Deliverables</h2>
        {commitments.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing open.</p>
        )}
        <div className="divide-y">
          {commitments.map((c) => (
            <div key={c.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="flex-1">{c.title}</span>
              {c.due_on && (
                <span className="text-muted-foreground">
                  due {new Date(c.due_on).toLocaleDateString("en-GB")}
                </span>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  run(() => setCommitmentStatus(c.id, "done"), "Marked done.")
                }
              >
                <Check className="h-4 w-4" /> Done
              </Button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="New deliverable"
            placeholder="New deliverable, e.g. UK strategy doc"
            className="max-w-sm"
            value={deliverable.title}
            onChange={(e) =>
              setDeliverable({ ...deliverable, title: e.target.value })
            }
          />
          <Input
            aria-label="Due date"
            type="date"
            className="w-44"
            value={deliverable.due_on}
            onChange={(e) =>
              setDeliverable({ ...deliverable, due_on: e.target.value })
            }
          />
          <Button
            variant="outline"
            onClick={() =>
              deliverable.title.trim()
                ? run(async () => {
                    await addCommitment({
                      title: deliverable.title.trim(),
                      supplier_id: supplierId,
                      due_on: deliverable.due_on || null,
                      direction: "we_owe",
                    });
                    setDeliverable({ title: "", due_on: "" });
                  }, "Deliverable added.")
                : setMessage("Type the deliverable first")
            }
          >
            Add
          </Button>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Live opportunities ({opportunities.length})
          </h2>
          <Link
            to="/pipeline"
            className="text-sm text-sky-700 underline dark:text-sky-300"
          >
            Open the pipeline
          </Link>
        </div>
        {opportunities.length === 0 && (
          <p className="text-sm text-muted-foreground">None yet.</p>
        )}
        <div className="divide-y">
          {opportunities.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center gap-3 py-2 text-sm"
            >
              <Link
                to={`/companies/${o.company_id}/show`}
                className="w-40 font-medium hover:underline"
              >
                {o.company_name}
              </Link>
              <span className="flex-1">{o.what}</span>
              <span className="rounded bg-muted px-2 py-0.5 text-xs">
                {STAGE_TEXT[o.stage_code] ?? o.stage_code}
              </span>
              <span
                className={
                  "text-xs " +
                  (isLate(o.next_due)
                    ? "text-red-600"
                    : "text-muted-foreground")
                }
              >
                {o.next_step ?? "No next step"}
                {o.next_due &&
                  ` · ${new Date(o.next_due).toLocaleDateString("en-GB")}`}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">Remit</h2>
        <SupplierCompanyLink
          companyId={supplier.company_id}
          onSave={(companyId) =>
            run(
              () => updateSupplier(supplierId, { company_id: companyId }),
              "Company link saved.",
            )
          }
        />
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Territory"
        >
          {Object.entries(TERRITORY_CODES).map(([code, t]) => (
            <button
              key={code}
              type="button"
              aria-pressed={codes.includes(code)}
              onClick={() =>
                run(
                  () =>
                    updateSupplier(supplierId, {
                      territories: codes.includes(code)
                        ? codes.filter((c) => c !== code)
                        : [...codes, code],
                    }),
                  "Remit saved.",
                )
              }
              className={
                "rounded-full border px-3 py-1 text-sm " +
                (codes.includes(code)
                  ? "border-sky-700 bg-sky-700 text-white"
                  : "hover:bg-muted")
              }
            >
              {t.label}
            </button>
          ))}
        </div>
        <SupplierNotes
          key={supplier.id}
          markets={supplier.markets ?? ""}
          notes={supplier.notes ?? ""}
          onSave={(changes) =>
            run(() => updateSupplier(supplierId, changes), "Saved.")
          }
        />
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">
          Ringfenced and on-hold accounts ({rules.length})
        </h2>
        <p className="text-sm text-muted-foreground">
          Campaigns for {supplier.name} leave these out. Rules marked "all
          suppliers" apply everywhere.
        </p>
        <div className="max-h-80 divide-y overflow-auto">
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-48 font-medium">{r.company}</span>
              <span className="flex-1 text-muted-foreground">
                {RULE_LABELS[r.rule] ?? r.rule}
                {r.supplier_id === null && " (all suppliers)"}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove rule for ${r.company}`}
                onClick={() =>
                  run(() => removeRule(r.id), `Rule for ${r.company} removed.`)
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Company"
            placeholder="Company name"
            className="w-56"
            value={fence.company}
            onChange={(e) => setFence({ ...fence, company: e.target.value })}
          />
          <select
            aria-label="Rule"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={fence.rule}
            onChange={(e) => setFence({ ...fence, rule: e.target.value })}
          >
            {Object.entries(RULE_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            onClick={() =>
              fence.company.trim()
                ? run(async () => {
                    await addRule({
                      supplier_id: supplierId,
                      company: fence.company.trim(),
                      rule: fence.rule,
                      reason: fence.reason || null,
                    });
                    setFence({ company: "", rule: "protected", reason: "" });
                  }, "Rule added.")
                : setMessage("Type the company first")
            }
          >
            Add rule
          </Button>
        </div>
      </section>
    </div>
  );
};

interface SupplierNotesProps {
  markets: string;
  notes: string;
  onSave: (changes: { markets?: string | null; notes?: string | null }) => void;
}

const SupplierNotes = ({ markets, notes, onSave }: SupplierNotesProps) => {
  const [m, setM] = useState(markets);
  const [n, setN] = useState(notes);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm">
        <span className="text-muted-foreground">Markets</span>
        <Input
          value={m}
          onChange={(e) => setM(e.target.value)}
          onBlur={() => onSave({ markets: m || null })}
        />
      </label>
      <label className="space-y-1 text-sm">
        <span className="text-muted-foreground">Notes on the remit</span>
        <Textarea
          rows={2}
          value={n}
          onChange={(e) => setN(e.target.value)}
          onBlur={() => onSave({ notes: n || null })}
        />
      </label>
    </div>
  );
};

SupplierPage.path = "/suppliers/:id";
