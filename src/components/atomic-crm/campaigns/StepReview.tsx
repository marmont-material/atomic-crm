import { useEffect, useMemo, useState } from "react";
import { Mail, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Step } from "./Step";
import { fillDraft, mailtoLink } from "./campaignLogic";
import {
  removeRecipient,
  updateRecipient,
  updateRecipients,
  type Campaign,
  type Recipient,
} from "./campaignsApi";
import type { CampaignData } from "./useCampaignData";

const STATUS: Record<
  Recipient["draft_status"],
  { text: string; tone: string }
> = {
  none: { text: "No draft", tone: "bg-muted text-muted-foreground" },
  requested: {
    text: "Claude to write",
    tone: "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100",
  },
  written: {
    text: "Draft ready",
    tone: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100",
  },
  in_gmail: {
    text: "In Gmail drafts",
    tone: "bg-sky-100 text-sky-900 dark:bg-sky-900 dark:text-sky-100",
  },
  sent: { text: "Sent", tone: "bg-sky-700 text-white" },
  replied: { text: "Replied", tone: "bg-violet-700 text-white" },
};

const PASS: Record<Recipient["pass"], string> = {
  main: "",
  more_people: "Also at this brand",
  similar: "Similar brand",
};

interface StepReviewProps {
  campaign: Campaign;
  data: CampaignData;
  recipients: Recipient[];
  onChanged: () => void;
}

export const StepReview = ({
  campaign,
  data,
  recipients,
  onChanged,
}: StepReviewProps) => {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState("");
  const people = useMemo(
    () => new Map(data.people.map((p) => [p.id, p])),
    [data],
  );
  const brandName = (id: number | null) =>
    (id && data.companies.get(id)?.name) || "No company";

  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      setMessage(done);
      onChanged();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save");
    }
  };

  const chosen = recipients.filter((r) => selected.has(r.id));
  const noDraft = chosen.filter((r) => r.draft_status === "none");

  const fillFromBase = () => {
    if (!campaign.base_subject || !campaign.base_body) {
      setMessage("Write the base email in step 4 first");
      return;
    }
    return run(
      () =>
        Promise.all(
          noDraft.map((r) => {
            const person = people.get(r.contact_id);
            if (!person) return Promise.resolve();
            const brand = brandName(r.company_id);
            return updateRecipient(r.id, {
              draft_subject: fillDraft(campaign.base_subject!, person, brand),
              draft_body: fillDraft(campaign.base_body!, person, brand),
              draft_status: "written",
              hand_edited: false,
            });
          }),
        ),
      `${noDraft.length} drafts filled from your base email.`,
    );
  };

  const updatable = chosen.filter(
    (r) => r.draft_status === "written" && !r.hand_edited,
  );
  const skipped = chosen.filter(
    (r) => r.draft_status === "written" && r.hand_edited,
  ).length;

  const updateFromBase = () => {
    if (!campaign.base_subject || !campaign.base_body) {
      setMessage("Write the base email in step 4 first");
      return;
    }
    return run(
      () =>
        Promise.all(
          updatable.map((r) => {
            const person = people.get(r.contact_id);
            if (!person) return Promise.resolve();
            const brand = brandName(r.company_id);
            return updateRecipient(r.id, {
              draft_subject: fillDraft(campaign.base_subject!, person, brand),
              draft_body: fillDraft(campaign.base_body!, person, brand),
            });
          }),
        ),
      `${updatable.length} drafts updated from your base email.` +
        (skipped > 0 ? ` ${skipped} you edited by hand were left alone.` : ""),
    );
  };

  const askClaude = () =>
    run(
      () =>
        updateRecipients(
          noDraft.map((r) => r.id),
          { draft_status: "requested" },
        ),
      `${noDraft.length} marked for Claude to write. Ask me in a chat, or they'll come up in the morning brief.`,
    );

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Step
      number={5}
      title="Review and send"
      hint="Tick people, then fill drafts or ask Claude to write them. Open a draft to edit it, then put it in your mail or mark it sent. Nothing is sent from here."
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setSelected(
              selected.size === recipients.length
                ? new Set()
                : new Set(recipients.map((r) => r.id)),
            )
          }
        >
          {selected.size === recipients.length ? "Untick all" : "Tick all"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={fillFromBase}
          disabled={noDraft.length === 0}
        >
          Fill from base email ({noDraft.length})
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={updateFromBase}
          disabled={updatable.length === 0}
        >
          Update from base email ({updatable.length})
        </Button>
        <Button size="sm" onClick={askClaude} disabled={noDraft.length === 0}>
          Ask Claude to write ({noDraft.length})
        </Button>
      </div>
      <p
        aria-live="polite"
        aria-atomic="true"
        className="text-sm text-muted-foreground"
      >
        {message}
      </p>

      <div className="max-h-[28rem] divide-y overflow-auto rounded-lg border">
        {recipients.map((r) => (
          <RecipientRow
            key={r.id}
            recipient={r}
            name={people.get(r.contact_id)?.name ?? "Unknown"}
            email={people.get(r.contact_id)?.email ?? ""}
            brand={brandName(r.company_id)}
            selected={selected.has(r.id)}
            onToggle={() => toggle(r.id)}
            run={run}
          />
        ))}
      </div>
    </Step>
  );
};

interface RecipientRowProps {
  recipient: Recipient;
  name: string;
  email: string;
  brand: string;
  selected: boolean;
  onToggle: () => void;
  run: (action: () => Promise<unknown>, done: string) => void;
}

const RecipientRow = ({
  recipient: r,
  name,
  email,
  brand,
  selected,
  onToggle,
  run,
}: RecipientRowProps) => {
  const [subject, setSubject] = useState(r.draft_subject ?? "");
  const [body, setBody] = useState(r.draft_body ?? "");
  useEffect(() => {
    setSubject(r.draft_subject ?? "");
    setBody(r.draft_body ?? "");
  }, [r.draft_subject, r.draft_body]);
  const status = STATUS[r.draft_status];
  const suggestion = r.pass === "similar" || r.picked_by === "claude";

  return (
    <div
      className={
        "p-3 " + (suggestion ? "border-l-2 border-dashed border-l-sky-600" : "")
      }
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1"
          checked={selected}
          onChange={onToggle}
          aria-label={`Tick ${name}`}
        />
        <div className="min-w-0 flex-1">
          <div className="font-medium">{brand}</div>
          <div className="text-sm text-muted-foreground">
            {name} · {email}
            {PASS[r.pass] && ` · ${PASS[r.pass]}`}
          </div>
        </div>
        {r.hand_edited && (
          <span className="text-xs text-muted-foreground">Edited by you</span>
        )}
        <span className={"rounded-full px-2 py-0.5 text-xs " + status.tone}>
          {status.text}
        </span>
      </div>
      <details className="ml-7 mt-2">
        <summary className="cursor-pointer text-sm text-sky-700 dark:text-sky-300">
          Open draft
        </summary>
        <div className="mt-2 space-y-2">
          <Input
            aria-label="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <Textarea
            aria-label="Email"
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() =>
                run(
                  () =>
                    updateRecipient(r.id, {
                      draft_subject: subject,
                      draft_body: body,
                      hand_edited: true,
                      draft_status:
                        r.draft_status === "none" ||
                        r.draft_status === "requested"
                          ? "written"
                          : r.draft_status,
                    }),
                  "Draft saved.",
                )
              }
            >
              Save draft
            </Button>
            <a
              href={mailtoLink(email, subject, body)}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              <Mail className="h-4 w-4" /> Open in my mail app
            </a>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  () => updateRecipient(r.id, { draft_status: "in_gmail" }),
                  "Marked as in Gmail drafts.",
                )
              }
            >
              It's in Gmail drafts
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  () => updateRecipient(r.id, { draft_status: "sent" }),
                  "Marked as sent.",
                )
              }
            >
              I've sent it
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  () => updateRecipient(r.id, { draft_status: "replied" }),
                  "Marked as replied.",
                )
              }
            >
              They replied
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                run(
                  () => removeRecipient(r.id),
                  `${name} taken off this campaign.`,
                )
              }
            >
              <Trash2 className="h-4 w-4" /> Take off
            </Button>
          </div>
        </div>
      </details>
    </div>
  );
};
