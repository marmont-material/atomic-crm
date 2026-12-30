import { useEffect, useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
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
  STATUS_LABELS,
  addLine,
  createProgramme,
  setPeople,
  updateLine,
  updateProgramme,
  type Line,
  type Person,
  type Programme,
  type Stage,
} from "./opportunities";

interface ProgrammeEditorProps {
  open: boolean;
  onClose: () => void;
  onSaved: (createdId?: number) => void;
  data: CampaignData;
  stages: Stage[];
  programme: Programme | null;
  presetCompanyId?: number;
}

type Form = {
  buyer: string;
  forBrand: string;
  name: string;
  season: string;
  status: Programme["status"];
  next_step: string;
  next_due: string;
  external_link: string;
  notes: string;
  people: Person[];
};

const toForm = (p: Programme | null, buyer: string): Form => ({
  buyer: p?.company_name ?? buyer,
  forBrand: p?.for_company_name ?? "",
  name: p?.name ?? "",
  season: p?.season ?? "",
  status: p?.status ?? "open",
  next_step: p?.next_step ?? "",
  next_due: p?.next_due ?? "",
  external_link: p?.external_link ?? "",
  notes: p?.notes ?? "",
  people: p?.people ?? [],
});

const label = "space-y-1 text-sm";
const select = "h-9 w-full rounded-md border bg-background px-2 text-sm";
const muted = "text-muted-foreground";

// The opportunity: who is buying, for whom, the people and next step, and its
// lines. A line is a fabric or product with its own supplier and stage.
export const ProgrammeEditor = ({
  open,
  onClose,
  onSaved,
  data,
  stages,
  programme,
  presetCompanyId,
}: ProgrammeEditorProps) => {
  const presetName = presetCompanyId
    ? (data.companies.get(presetCompanyId)?.name ?? "")
    : "";
  const [form, setForm] = useState<Form>(toForm(programme, presetName));
  const [error, setError] = useState("");

  useEffect(() => {
    setForm(toForm(programme, presetName));
    setError("");
  }, [programme, presetName, open]);

  const companies = [...data.companies.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const find = (name: string) =>
    companies.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
  const buyer = find(form.buyer);
  const forBrand = form.forBrand.trim() ? find(form.forBrand) : undefined;
  const people = data.people.filter(
    (p) =>
      p.company_id &&
      (p.company_id === buyer?.id || p.company_id === forBrand?.id),
  );
  const set = (changes: Partial<Form>) =>
    setForm((f) => ({ ...f, ...changes }));

  const save = async () => {
    if (!buyer) return setError("Pick who is buying from the list");
    if (form.forBrand.trim() && !forBrand)
      return setError(
        "Pick the brand it's for from the list, or leave it empty",
      );
    if (!form.name.trim())
      return setError("Give it a name, e.g. AW27 high-stretch soft interlocks");
    try {
      if (!programme) {
        const id = await createProgramme({
          company_id: buyer.id,
          for_company_id: forBrand?.id ?? null,
          name: form.name,
          season: form.season,
          next_step: form.next_step,
          next_due: form.next_due,
          external_link: form.external_link,
          people: form.people,
        });
        onSaved(id);
        return;
      }
      await updateProgramme(programme.id, {
        for_company_id: forBrand?.id ?? null,
        name: form.name.trim(),
        season: form.season.trim() || null,
        status: form.status,
        next_step: form.next_step.trim() || null,
        next_due: form.next_due || null,
        external_link: form.external_link.trim() || null,
        notes: form.notes || null,
      });
      await setPeople(programme.id, form.people);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {programme ? programme.name : "New opportunity"}
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <datalist id="programme-companies">
            {companies.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              <span className={muted}>Who is buying</span>
              <Input
                list="programme-companies"
                value={form.buyer}
                disabled={!!programme}
                placeholder="A brand, a mill, a garment maker"
                onChange={(e) => set({ buyer: e.target.value, people: [] })}
              />
            </label>
            <label className={label}>
              <span className={muted}>For which brand (if on behalf)</span>
              <Input
                list="programme-companies"
                value={form.forBrand}
                placeholder="Optional"
                onChange={(e) => set({ forBrand: e.target.value })}
              />
            </label>
          </div>
          <label className={label + " block"}>
            <span className={muted}>The opportunity</span>
            <Input
              value={form.name}
              placeholder="e.g. AW27 high-stretch soft interlocks"
              onChange={(e) => set({ name: e.target.value })}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              <span className={muted}>Season or programme</span>
              <Input
                value={form.season}
                placeholder="e.g. AW27"
                onChange={(e) => set({ season: e.target.value })}
              />
            </label>
            {programme && (
              <label className={label}>
                <span className={muted}>Status</span>
                <select
                  className={select}
                  value={form.status}
                  onChange={(e) =>
                    set({ status: e.target.value as Programme["status"] })
                  }
                >
                  {Object.entries(STATUS_LABELS).map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="grid grid-cols-[1fr_10rem] gap-3">
            <label className={label}>
              <span className={muted}>Next step</span>
              <Input
                value={form.next_step}
                placeholder="e.g. send the offers, call on Monday"
                onChange={(e) => set({ next_step: e.target.value })}
              />
            </label>
            <label className={label}>
              <span className={muted}>By</span>
              <Input
                type="date"
                value={form.next_due}
                onChange={(e) => set({ next_due: e.target.value })}
              />
            </label>
          </div>
          <label className={label + " block"}>
            <span className={muted}>
              Link to it in another system (optional)
            </span>
            <div className="flex gap-2">
              <Input
                value={form.external_link}
                placeholder="e.g. the record in a supplier's own CRM"
                onChange={(e) => set({ external_link: e.target.value })}
              />
              {form.external_link.startsWith("http") && (
                <a
                  href={form.external_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-md border px-2"
                  aria-label="Open the link"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </label>

          <PeoplePicker
            people={people}
            chosen={form.people}
            onChange={(chosen) => set({ people: chosen })}
            empty={
              buyer
                ? "No contacts at these companies."
                : "Pick who is buying first."
            }
          />

          {programme && (
            <label className={label + " block"}>
              <span className={muted}>Notes</span>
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
              {programme ? "Save" : "Create, then add lines"}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>

          {programme && (
            <Lines
              programme={programme}
              data={data}
              stages={stages}
              onChanged={() => onSaved()}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

interface PeoplePickerProps {
  people: CampaignData["people"];
  chosen: Person[];
  onChange: (people: Person[]) => void;
  empty: string;
}

const PeoplePicker = ({
  people,
  chosen,
  onChange,
  empty,
}: PeoplePickerProps) => (
  <div className="space-y-2">
    <div className="text-sm text-muted-foreground">People involved</div>
    {people.length === 0 && (
      <p className="text-xs text-muted-foreground">{empty}</p>
    )}
    <div className="max-h-48 space-y-1 overflow-auto">
      {people.map((p) => {
        const link = chosen.find((c) => c.contact_id === p.id);
        return (
          <div key={p.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label={`Involve ${p.name}`}
              checked={!!link}
              onChange={() =>
                onChange(
                  link
                    ? chosen.filter((c) => c.contact_id !== p.id)
                    : [...chosen, { contact_id: p.id, role: null }],
                )
              }
            />
            <span className="flex-1">
              {p.name}
              {p.title && (
                <span className="text-muted-foreground">, {p.title}</span>
              )}
            </span>
            {link && (
              <select
                aria-label={`Role of ${p.name}`}
                className="h-8 rounded-md border bg-background px-2 text-xs"
                value={link.role ?? ""}
                onChange={(e) =>
                  onChange(
                    chosen.map((c) =>
                      c.contact_id === p.id
                        ? { ...c, role: e.target.value || null }
                        : c,
                    ),
                  )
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
  </div>
);

interface LinesProps {
  programme: Programme;
  data: CampaignData;
  stages: Stage[];
  onChanged: () => void;
}

// Each line saves as soon as it changes: no separate save step.
const Lines = ({ programme, data, stages, onChanged }: LinesProps) => {
  const [draft, setDraft] = useState({
    what: "",
    kind: "product" as Line["kind"],
    supplier: "",
    stage: "enquiry",
  });
  const [error, setError] = useState("");

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError("");
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  return (
    <section className="space-y-3 rounded-xl border p-3">
      <div>
        <h3 className="font-medium">Lines ({programme.lines.length})</h3>
        <p className="text-xs text-muted-foreground">
          Add a line when a fabric or product splits off. Each has its own
          supplier and stage.
        </p>
      </div>
      {programme.lines.map((l) => (
        <LineRow key={l.id} line={l} data={data} stages={stages} run={run} />
      ))}
      <div className="space-y-2 rounded-lg bg-muted p-2">
        <div className="grid grid-cols-2 gap-2">
          <Input
            aria-label="New line"
            placeholder="Fabric or product"
            value={draft.what}
            onChange={(e) => setDraft({ ...draft, what: e.target.value })}
          />
          <select
            aria-label="Supplier for the new line"
            className={select}
            value={draft.supplier}
            onChange={(e) => setDraft({ ...draft, supplier: e.target.value })}
          >
            <option value="">No supplier yet</option>
            {data.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={draft.kind === "sourcing_request"}
              onChange={() =>
                setDraft({
                  ...draft,
                  kind:
                    draft.kind === "sourcing_request"
                      ? "product"
                      : "sourcing_request",
                })
              }
            />
            Sourcing request (find a supplier)
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              draft.what.trim()
                ? run(async () => {
                    await addLine(programme.id, {
                      what: draft.what,
                      kind: draft.kind,
                      supplier_id: draft.supplier
                        ? Number(draft.supplier)
                        : null,
                      stage_code: draft.stage,
                    });
                    setDraft({
                      what: "",
                      kind: "product",
                      supplier: "",
                      stage: "enquiry",
                    });
                  })
                : setError("Type the fabric or product first")
            }
          >
            <Plus className="h-4 w-4" /> Add line
          </Button>
        </div>
      </div>
      <p aria-live="polite" className="text-sm text-red-600">
        {error}
      </p>
    </section>
  );
};

interface LineRowProps {
  line: Line;
  data: CampaignData;
  stages: Stage[];
  run: (action: () => Promise<unknown>) => void;
}

const LineRow = ({ line, data, stages, run }: LineRowProps) => {
  const [what, setWhat] = useState(line.what);
  const [step, setStep] = useState(line.next_step ?? "");
  return (
    <div className="space-y-2 rounded-lg border p-2">
      <div className="grid grid-cols-2 gap-2">
        <Input
          aria-label="Fabric or product"
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          onBlur={() =>
            what !== line.what && run(() => updateLine(line, { what }))
          }
        />
        <select
          aria-label="Supplier"
          className={select}
          value={line.supplier_id ?? ""}
          onChange={(e) =>
            run(() =>
              updateLine(line, {
                supplier_id: e.target.value ? Number(e.target.value) : null,
              }),
            )
          }
        >
          <option value="">
            {line.kind === "sourcing_request"
              ? "Supplier to find"
              : "No supplier yet"}
          </option>
          {data.suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label="Stage"
          className={select}
          value={line.stage_code}
          onChange={(e) =>
            run(() => updateLine(line, { stage_code: e.target.value }))
          }
        >
          {stages.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
        <Input
          aria-label="By"
          type="date"
          value={line.next_due ?? ""}
          onChange={(e) =>
            run(() => updateLine(line, { next_due: e.target.value || null }))
          }
        />
      </div>
      <Input
        aria-label="Next step for this line"
        placeholder="Next step"
        value={step}
        onChange={(e) => setStep(e.target.value)}
        onBlur={() =>
          step !== (line.next_step ?? "") &&
          run(() => updateLine(line, { next_step: step || null }))
        }
      />
    </div>
  );
};
