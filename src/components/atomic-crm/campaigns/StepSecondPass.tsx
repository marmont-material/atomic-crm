import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Step } from "./Step";
import {
  DEFAULT_AUDIENCE,
  judgePeople,
  morePeople,
  pickMainPeople,
  similarBrands,
  brandsWithLiveContact,
  type Audience,
  type Verdict,
} from "./campaignLogic";
import { buildRuleMap } from "./supplierRules";
import { addRecipients, type Recipient } from "./campaignsApi";
import type { CampaignData } from "./useCampaignData";

interface StepSecondPassProps {
  campaignId: number;
  supplierId: number | null;
  data: CampaignData;
  audience: Audience;
  recipients: Recipient[];
  onSaved: () => void;
}

type Offer = {
  verdict: Verdict;
  pass: "more_people" | "similar";
  why: string;
  defaultOn: boolean;
};

// Second pass: once the main list is set, offer more people at those brands
// and similar brands. Most start ticked; colleagues at brands where someone is
// already engaged start unticked, so you go lighter on them.
export const StepSecondPass = ({
  campaignId,
  supplierId,
  data,
  audience,
  recipients,
  onSaved,
}: StepSecondPassProps) => {
  const [choices, setChoices] = useState<Map<number, boolean>>(new Map());
  const [message, setMessage] = useState("");
  const supplier = data.suppliers.find((s) => s.id === supplierId);
  const ruleMap = useMemo(
    () => buildRuleMap(data.companies, data.rules, supplier),
    [data, supplier],
  );
  const isOn = (o: Offer) => choices.get(o.verdict.person.id) ?? o.defaultOn;
  const setOn = (list: Offer[], on: boolean) =>
    setChoices((c) => {
      const next = new Map(c);
      for (const o of list) next.set(o.verdict.person.id, on);
      return next;
    });

  const offers = useMemo<Offer[]>(() => {
    const today = new Date();
    const inList = new Set(recipients.map((r) => r.contact_id));
    const listBrands = new Set(
      recipients.map((r) => r.company_id).filter(Boolean) as number[],
    );
    const cutsOnly = {
      ...DEFAULT_AUDIENCE,
      cut_dishang: audience.cut_dishang,
      cut_recent: audience.cut_recent,
      cut_on_hold: audience.cut_on_hold,
      levels: audience.levels,
    };
    const verdicts = judgePeople(
      data.people,
      data.companies,
      cutsOnly,
      data.recentDays,
      today,
      { staleMonths: data.staleMonths, rules: ruleMap },
    );
    const live = brandsWithLiveContact(data.people, data.staleMonths, today);
    const more: Offer[] = morePeople(verdicts, inList).map((verdict) => {
      const hasLive = live.has(verdict.person.company_id ?? -1);
      return {
        verdict,
        pass: "more_people",
        why: hasLive
          ? "Brand has a live contact: go lighter"
          : "Also at this brand",
        defaultOn: !hasLive,
      };
    });
    const similar = similarBrands(data.companies, listBrands);
    const similarIds = new Set(similar.map((s) => s.company.id));
    const sharedBy = new Map(similar.map((s) => [s.company.id, s.shared]));
    const nameOf = (id: number) =>
      data.labels.find((l) => l.id === id)?.name ?? "";
    const best = pickMainPeople(
      verdicts.filter(
        (v) => v.person.company_id && similarIds.has(v.person.company_id),
      ),
      data.companies,
      cutsOnly,
    );
    const similarOffers: Offer[] = best.map((verdict) => ({
      verdict,
      pass: "similar",
      why: `Shares ${(sharedBy.get(verdict.person.company_id!) ?? []).map(nameOf).join(", ")}`,
      defaultOn: true,
    }));
    return [...more, ...similarOffers].filter(
      (o) => !inList.has(o.verdict.person.id),
    );
  }, [data, audience, recipients, ruleMap]);

  const ticked = offers.filter(isOn);
  const brandName = (id: number | null) =>
    (id && data.companies.get(id)?.name) || "No company";

  const add = async () => {
    try {
      await addRecipients(
        campaignId,
        ticked.map((o) => ({
          contact_id: o.verdict.person.id,
          company_id: o.verdict.person.company_id,
          pass: o.pass,
          picked_by: "app" as const,
        })),
      );
      setMessage(`Added ${ticked.length}.`);
      setChoices(new Map());
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not add");
    }
  };

  const setTickedAll = setOn;

  const section = (pass: Offer["pass"], title: string, empty: string) => {
    const list = offers.filter((o) => o.pass === pass);
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <h3 className="font-medium">
            {title} ({list.length})
          </h3>
          {list.length > 0 && (
            <>
              <button
                type="button"
                className="text-sm text-sky-700 underline dark:text-sky-300"
                onClick={() => setTickedAll(list, true)}
              >
                Tick all
              </button>
              <button
                type="button"
                className="text-sm text-sky-700 underline dark:text-sky-300"
                onClick={() => setTickedAll(list, false)}
              >
                Untick all
              </button>
            </>
          )}
        </div>
        {list.length === 0 && (
          <p className="text-sm text-muted-foreground">{empty}</p>
        )}
        <div className="max-h-[28rem] divide-y overflow-auto rounded-lg border">
          {list.map((o) => (
            <label
              key={o.verdict.person.id}
              className={
                "flex items-start gap-3 p-3 " +
                (pass === "similar"
                  ? "border-l-2 border-dashed border-l-sky-600"
                  : "")
              }
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={isOn(o)}
                onChange={() => setOn([o], !isOn(o))}
              />
              <div className="min-w-0 flex-1">
                <div className="font-medium">
                  {brandName(o.verdict.person.company_id)}
                </div>
                <div className="text-sm text-muted-foreground">
                  {o.verdict.person.name}
                  {o.verdict.person.title ? `, ${o.verdict.person.title}` : ""}
                </div>
              </div>
              <span className="text-xs text-muted-foreground">{o.why}</span>
            </label>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Step
      number={3}
      title="Catch more"
      hint="More people at the brands you picked, and similar brands you didn't. All ticked: untick what you don't want, then add."
    >
      {section(
        "more_people",
        "More people at your brands",
        "Nobody else at these brands passes the cuts.",
      )}
      {section(
        "similar",
        "Similar brands (suggestions)",
        "No suggestions yet. They come from shared labels, so they grow as you label.",
      )}
      <div className="flex items-center gap-3">
        <Button onClick={add} disabled={ticked.length === 0}>
          Add ticked ({ticked.length})
        </Button>
        <span
          aria-live="polite"
          aria-atomic="true"
          className="text-sm text-muted-foreground"
        >
          {message}
        </span>
      </div>
    </Step>
  );
};
