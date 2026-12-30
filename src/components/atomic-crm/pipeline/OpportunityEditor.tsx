import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CampaignData } from "../campaigns/useCampaignData";
import {
  ROLES,
  addSupplierToEnquiry,
  createOpportunity,
  setEnquiryContacts,
  updateCard,
  updateEnquiry,
  type Opportunity,
  type OpportunityContact,
  type Stage,
} from "./opportunities";

interface OpportunityEditorProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  data: CampaignData;
  stages: Stage[];
  opportunity: Opportunity | null;
  presetCompanyId?: number;
}

type Form = {
  company: string;
  kind: "product" | "sourcing_request";
  what: string;
  season: string;
  supplier_id: string;
  stage_code: string;
  next_step: string;
  next_due: string;
  size_note: string;
  notes: string;
  contacts: OpportunityContact[];
};

const fromOpportunity = (o: Opportunity | null, companyName: string): Form => ({
  company: o?.company_name ?? companyName,
  kind: o?.kind ?? "product",
  what: o?.what ?? "",
  season: o?.season ?? "",
  supplier_id: o?.supplier_id ? String(o.supplier_id) : "",
  stage_code: o?.stage_code ?? "enquiry",
  next_step: o?.next_step ?? "",
  next_due: o?.next_due ?? "",
  size_note: o?.size_note ?? "",
  notes: o?.notes ?? "",
  contacts: o?.contacts ?? [],
});

const field = "space-y-1 text-sm";
const select = "h-9 w-full rounded-md border bg-background px-2 text-sm";

// One form for a new card and for editing one. A card is one supplier against
// one brand enquiry; a sourcing request can start with no supplier.
export const OpportunityEditor = ({
  open,
  onClose,
  onSaved,
  data,
  stages,
  opportunity,
  presetCompanyId,
}: OpportunityEditorProps) => {
  const presetName = presetCompanyId
    ? (data.companies.get(presetCompanyId)?.name ?? "")
    : "";
  const [form, setForm] = useState<Form>(
    fromOpportunity(opportunity, presetName),
  );
  const [extraSupplier, setExtraSupplier] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setForm(fromOpportunity(opportunity, presetName));
    setError("");
  }, [opportunity, presetName, open]);

  const companies = [...data.companies.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const company = companies.find(
    (c) => c.name.toLowerCase() === form.company.trim().toLowerCase(),
  );
  const people = company
    ? data.people.filter((p) => p.company_id === company.id)
    : [];
  const set = (changes: Partial<Form>) =>
    setForm((f) => ({ ...f, ...changes }));

  const toggleContact = (contactId: number) =>
    set({
      contacts: form.contacts.some((c) => c.contact_id === contactId)
        ? form.contacts.filter((c) => c.contact_id !== contactId)
        : [...form.contacts, { contact_id: contactId, role: null }],
    });

  const save = async () => {
    if (!company) return setError("Pick a brand from the list");
    if (!form.what.trim())
      return setError("Say what it is, e.g. stretch shell for AW27");
    try {
      const supplierId = form.supplier_id ? Number(form.supplier_id) : null;
      if (!opportunity) {
        await createOpportunity({
          company_id: company.id,
          kind: form.kind,
          what: form.what,
          season: form.season,
          supplier_id: supplierId,
          stage_code: form.stage_code,
          next_step: form.next_step,
          next_due: form.next_due,
          size_note: form.size_note,
          contacts: form.contacts,
        });
      } else {
        await updateCard(opportunity.id, {
          stage_code: form.stage_code,
          next_step: form.next_step || null,
          next_due: form.next_due || null,
          size_note: form.size_note || null,
          notes: form.notes || null,
          supplier_id: supplierId,
        });
        await updateEnquiry(opportunity.enquiry_id, {
          product: form.what.trim(),
        });
        await setEnquiryContacts(opportunity.enquiry_id, form.contacts);
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  const addSupplier = async () => {
    if (!opportunity || !extraSupplier) return;
    try {
      await addSupplierToEnquiry(opportunity.enquiry_id, Number(extraSupplier));
      setExtraSupplier("");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add the supplier");
    }
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {opportunity
              ? `${opportunity.company_name}: ${opportunity.what}`
              : "New opportunity"}
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <label className={field + " block"}>
            <span className="text-muted-foreground">Brand</span>
            <Input
              list="pipeline-companies"
              value={form.company}
              disabled={!!opportunity}
              onChange={(e) => set({ company: e.target.value, contacts: [] })}
            />
            <datalist id="pipeline-companies">
              {companies.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </label>

          <div className="flex gap-2" role="group" aria-label="Kind">
            {(
              [
                ["product", "Product enquiry"],
                ["sourcing_request", "Sourcing request"],
              ] as const
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={form.kind === value}
                disabled={!!opportunity}
                onClick={() => set({ kind: value })}
                className={
                  "rounded-full border px-3 py-1 text-sm " +
                  (form.kind === value
                    ? "border-sky-700 bg-sky-700 text-white"
                    : "hover:bg-muted")
                }
              >
                {text}
              </button>
            ))}
          </div>

          <label className={field + " block"}>
            <span className="text-muted-foreground">What it is</span>
            <Input
              value={form.what}
              placeholder="e.g. stretch shell, recycled fleece"
              onChange={(e) => set({ what: e.target.value })}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className={field}>
              <span className="text-muted-foreground">Season or programme</span>
              <Input
                value={form.season}
                disabled={!!opportunity}
                placeholder="e.g. AW27"
                onChange={(e) => set({ season: e.target.value })}
              />
            </label>
            <label className={field}>
              <span className="text-muted-foreground">Supplier</span>
              <select
                className={select}
                value={form.supplier_id}
                onChange={(e) => set({ supplier_id: e.target.value })}
              >
                <option value="">None yet</option>
                {data.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              <span className="text-muted-foreground">Stage</span>
              <select
                className={select}
                value={form.stage_code}
                onChange={(e) => set({ stage_code: e.target.value })}
              >
                {stages.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              <span className="text-muted-foreground">
                Rough size (optional)
              </span>
              <Input
                value={form.size_note}
                placeholder="e.g. 5,000 m a season"
                onChange={(e) => set({ size_note: e.target.value })}
              />
            </label>
          </div>

          <div className="grid grid-cols-[1fr_10rem] gap-3">
            <label className={field}>
              <span className="text-muted-foreground">Next step</span>
              <Input
                value={form.next_step}
                placeholder="e.g. chase feedback on samples"
                onChange={(e) => set({ next_step: e.target.value })}
              />
            </label>
            <label className={field}>
              <span className="text-muted-foreground">By</span>
              <Input
                type="date"
                value={form.next_due}
                onChange={(e) => set({ next_due: e.target.value })}
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-sm text-muted-foreground">People involved</div>
            {!company && (
              <p className="text-xs text-muted-foreground">
                Pick the brand first.
              </p>
            )}
            {company && people.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No contacts at this brand.
              </p>
            )}
            {people.map((p) => {
              const link = form.contacts.find((c) => c.contact_id === p.id);
              return (
                <div key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!link}
                    onChange={() => toggleContact(p.id)}
                    aria-label={`Involve ${p.name}`}
                  />
                  <span className="flex-1">
                    {p.name}
                    {p.title ? (
                      <span className="text-muted-foreground">, {p.title}</span>
                    ) : null}
                  </span>
                  {link && (
                    <select
                      aria-label={`Role of ${p.name}`}
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      value={link.role ?? ""}
                      onChange={(e) =>
                        set({
                          contacts: form.contacts.map((c) =>
                            c.contact_id === p.id
                              ? { ...c, role: e.target.value || null }
                              : c,
                          ),
                        })
                      }
                    >
                      <option value="">Role</option>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>

          {opportunity && (
            <label className={field + " block"}>
              <span className="text-muted-foreground">Notes</span>
              <Textarea
                rows={3}
                value={form.notes}
                onChange={(e) => set({ notes: e.target.value })}
              />
            </label>
          )}

          <p aria-live="polite" className="text-sm text-red-600">
            {error}
          </p>
          <div className="flex gap-2">
            <Button onClick={save}>
              {opportunity ? "Save" : "Add opportunity"}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>

          {opportunity && (
            <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
              <div>
                Offer another supplier for the same enquiry (its own card and
                stage)
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Another supplier"
                  className={select}
                  value={extraSupplier}
                  onChange={(e) => setExtraSupplier(e.target.value)}
                >
                  <option value="">Pick a supplier</option>
                  {data.suppliers
                    .filter((s) => s.id !== opportunity.supplier_id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
                <Button
                  variant="outline"
                  onClick={addSupplier}
                  disabled={!extraSupplier}
                >
                  Add
                </Button>
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
