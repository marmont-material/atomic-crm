import { useMemo, useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Step } from "./Step";
import {
  TYPE_LABELS,
  judgePeople,
  leftOutBrands,
  pickMainPeople,
  type Audience,
} from "./campaignLogic";
import { buildRuleMap } from "./supplierRules";
import { LEVELS, LEVEL_HINTS, LEVEL_LABELS } from "../levels/levels";
import { saveMainList, type Recipient } from "./campaignsApi";
import type { CampaignData } from "./useCampaignData";

interface ChipProps {
  on: boolean;
  onClick: () => void;
  children: string;
  title?: string;
}

const Chip = ({ on, onClick, children, title }: ChipProps) => (
  <button
    type="button"
    title={title}
    aria-pressed={on}
    onClick={onClick}
    className={
      "rounded-full border px-3 py-1 text-sm " +
      (on ? "border-sky-700 bg-sky-700 text-white" : "hover:bg-muted")
    }
  >
    {children}
  </button>
);

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

interface StepWhoProps {
  campaignId: number;
  supplierId: number | null;
  data: CampaignData;
  audience: Audience;
  recipients: Recipient[];
  onAudience: (next: Audience) => void;
  onSaved: () => void;
}

export const StepWho = ({
  campaignId,
  supplierId,
  data,
  audience,
  recipients,
  onAudience,
  onSaved,
}: StepWhoProps) => {
  const [message, setMessage] = useState("");
  const supplier = data.suppliers.find((s) => s.id === supplierId);
  const ruleMap = useMemo(
    () => buildRuleMap(data.companies, data.rules, supplier),
    [data, supplier],
  );
  const verdicts = useMemo(
    () =>
      judgePeople(
        data.people,
        data.companies,
        audience,
        data.recentDays,
        new Date(),
        { staleMonths: data.staleMonths, rules: ruleMap },
      ),
    [data, audience, ruleMap],
  );
  const main = useMemo(
    () => pickMainPeople(verdicts, data.companies, audience),
    [verdicts, data, audience],
  );
  const leftOut = useMemo(
    () => leftOutBrands(verdicts, data.companies),
    [verdicts, data],
  );
  const set = (changes: Partial<Audience>) =>
    onAudience({ ...audience, ...changes });

  const countries = [
    ...data.countries.filter((c) => c === "United Kingdom" || c === "Ireland"),
    ...data.countries.filter((c) => c !== "United Kingdom" && c !== "Ireland"),
  ];
  const headings = [
    ...data.headings,
    { id: 0, name: "No heading", sort_order: 99 },
  ];
  const brandName = (id: number | null) =>
    (id && data.companies.get(id)?.name) || "No company";

  const bringBack = (companyId: number) => {
    const person = verdicts.find(
      (v) => v.person.company_id === companyId && !v.locked,
    );
    if (person)
      set({
        hand_in: [...audience.hand_in, person.person.id],
        hand_out: audience.hand_out.filter((id) => id !== person.person.id),
      });
  };

  const useList = async () => {
    try {
      await saveMainList(
        campaignId,
        main.map((v) => ({
          contact_id: v.person.id,
          company_id: v.person.company_id,
          pass: "main" as const,
          picked_by: "bradley" as const,
        })),
        recipients,
      );
      setMessage(`List saved: ${main.length} people.`);
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save the list");
    }
  };

  return (
    <Step
      number={2}
      title="Who gets it?"
      hint="Everyone starts in. Pick what to narrow by. If any filter that's on removes someone, they're out and you'll see why."
    >
      <div className="space-y-3">
        <FilterRow title="Type">
          {Object.entries(TYPE_LABELS).map(([value, text]) => (
            <Chip
              key={value}
              on={audience.types.includes(value)}
              onClick={() => set({ types: toggle(audience.types, value) })}
            >
              {text}
            </Chip>
          ))}
        </FilterRow>
        <FilterRow title="Country">
          {countries.map((c) => (
            <Chip
              key={c}
              on={audience.countries.includes(c)}
              onClick={() => set({ countries: toggle(audience.countries, c) })}
            >
              {c}
            </Chip>
          ))}
        </FilterRow>
        <FilterRow title="Level">
          {LEVELS.map((l) => (
            <Chip
              key={l}
              on={audience.levels.includes(l)}
              onClick={() => set({ levels: toggle(audience.levels, l) })}
              title={LEVEL_HINTS[l]}
            >
              {LEVEL_LABELS[l]}
            </Chip>
          ))}
        </FilterRow>
        {headings.map((h) => {
          const labels = data.labels.filter(
            (l) => (l.heading_id ?? 0) === h.id,
          );
          if (labels.length === 0) return null;
          return (
            <FilterRow key={h.id} title={h.name}>
              {labels.map((l) => (
                <Chip
                  key={l.id}
                  on={audience.labels.includes(l.id)}
                  onClick={() => set({ labels: toggle(audience.labels, l.id) })}
                >
                  {l.name}
                </Chip>
              ))}
            </FilterRow>
          );
        })}
        {data.labels.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No labels yet. Add them on a company page or on the Labels screen,
            and they'll show here.
          </p>
        )}
        {audience.labels.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={audience.unlabelled_in}
              onChange={() => set({ unlabelled_in: !audience.unlabelled_in })}
            />
            Keep brands that aren't labelled yet (marked so you can check them)
          </label>
        )}
      </div>

      <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
        <div className="font-medium">Left out unless you switch these off</div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={audience.cut_dishang}
            onChange={() => set({ cut_dishang: !audience.cut_dishang })}
          />
          Dishang's accounts
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={audience.cut_recent}
            onChange={() => set({ cut_recent: !audience.cut_recent })}
          />
          Emailed in the last {data.recentDays} days
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={audience.cut_on_hold}
            onChange={() => set({ cut_on_hold: !audience.cut_on_hold })}
          />
          Brands on hold for {supplier?.name ?? "the supplier"}
        </label>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Lock className="h-3 w-3" /> Always left out: left, bounced, do not
          email, personal addresses held, missing emails
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-base">
          <span className="font-semibold">{main.length}</span> brands in, one
          person each · <span className="font-semibold">{leftOut.length}</span>{" "}
          left out
        </div>
        <Button onClick={useList}>Use this list ({main.length})</Button>
      </div>
      <p
        aria-live="polite"
        aria-atomic="true"
        className="text-sm text-muted-foreground"
      >
        {message}
      </p>

      <div className="max-h-[28rem] divide-y overflow-auto rounded-lg border">
        {main.map((v) => (
          <label key={v.person.id} className="flex items-start gap-3 p-3">
            <input
              type="checkbox"
              checked
              className="mt-1"
              onChange={() =>
                set({
                  hand_out: [...audience.hand_out, v.person.id],
                  hand_in: audience.hand_in.filter((id) => id !== v.person.id),
                })
              }
            />
            <div className="min-w-0 flex-1">
              <div className="font-medium">
                {brandName(v.person.company_id)}
              </div>
              <div className="text-sm text-muted-foreground">
                {v.person.name}
                {v.person.title ? `, ${v.person.title}` : ""} · {v.person.email}
              </div>
            </div>
            {v.notes.map((n) => (
              <span
                key={n}
                className="rounded-full border border-amber-500 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300"
              >
                {n}
              </span>
            ))}
          </label>
        ))}
      </div>

      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          Left out ({leftOut.length}) and why
        </summary>
        <div className="mt-2 divide-y">
          {leftOut.map(({ company, reason }) => {
            const canBringBack = verdicts.some(
              (v) => v.person.company_id === company.id && !v.locked,
            );
            return (
              <div
                key={company.id}
                className="flex items-center gap-3 py-2 text-sm"
              >
                <span className="flex-1">{company.name}</span>
                <span className="text-muted-foreground">{reason}</span>
                {canBringBack && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => bringBack(company.id)}
                  >
                    Bring back
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </details>
    </Step>
  );
};

const FilterRow = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="w-28 text-sm text-muted-foreground">{title}</span>
    {children}
  </div>
);
