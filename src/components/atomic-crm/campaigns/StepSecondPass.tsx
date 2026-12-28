import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Step } from "./Step";
import {
  DEFAULT_AUDIENCE,
  judgePeople,
  morePeople,
  pickMainPeople,
  similarBrands,
  type Audience,
  type Verdict,
} from "./campaignLogic";
import { addRecipients, type Recipient } from "./campaignsApi";
import type { CampaignData } from "./useCampaignData";

interface StepSecondPassProps {
  campaignId: number;
  data: CampaignData;
  audience: Audience;
  recipients: Recipient[];
  onSaved: () => void;
}

type Offer = { verdict: Verdict; pass: "more_people" | "similar"; why: string };

// Second pass: once the main list is set, offer more people at those brands
// and similar brands. All start ticked; untick what you don't want.
export const StepSecondPass = ({
  campaignId,
  data,
  audience,
  recipients,
  onSaved,
}: StepSecondPassProps) => {
  const [unticked, setUnticked] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState("");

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
      cut_warm: audience.cut_warm,
    };
    const verdicts = judgePeople(
      data.people,
      data.companies,
      cutsOnly,
      data.recentDays,
      today,
    );
    const more: Offer[] = morePeople(verdicts, inList).map((verdict) => ({
      verdict,
      pass: "more_people",
      why: "Also at this brand",
    }));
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
    }));
    return [...more, ...similarOffers].filter(
      (o) => !inList.has(o.verdict.person.id),
    );
  }, [data, audience, recipients]);

  const ticked = offers.filter((o) => !unticked.has(o.verdict.person.id));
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
      setUnticked(new Set());
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not add");
    }
  };

  const setTickedAll = (list: Offer[], on: boolean) =>
    setUnticked((s) => {
      const next = new Set(s);
      for (const o of list) {
        if (on) next.delete(o.verdict.person.id);
        else next.add(o.verdict.person.id);
      }
      return next;
    });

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
                checked={!unticked.has(o.verdict.person.id)}
                onChange={() =>
                  setUnticked((s) => {
                    const next = new Set(s);
                    if (next.has(o.verdict.person.id))
                      next.delete(o.verdict.person.id);
                    else next.add(o.verdict.person.id);
                    return next;
                  })
                }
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
