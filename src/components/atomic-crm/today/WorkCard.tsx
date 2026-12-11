import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  addDays,
  composeUrl,
  nextRun,
  type Mailbox,
  type WorkItem,
} from "./todayLogic";
import { todayIso, type TodayData } from "./useTodayData";

const STATE_LABELS: Record<string, string> = {
  proposed: "Draft proposed",
  approved: "Approved",
  in_mailbox: "In mailbox",
  sent: "Sent",
  matched: "Sent (matched)",
  awaiting_reply: "Awaiting reply",
  closed: "Closed",
};

const WARMTH_STYLES: Record<string, string> = {
  close:
    "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  warm: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  blind: "bg-muted text-muted-foreground",
};

interface WorkCardProps {
  item: WorkItem;
  data: TodayData;
  saving: boolean;
  onUpdate: (
    values: Partial<WorkItem>,
    override?: { kind: string; note?: string },
  ) => void;
  onMakeMain: () => void;
}

export const WorkCard = ({
  item,
  data,
  saving,
  onUpdate,
  onMakeMain,
}: WorkCardProps) => {
  const [showWhy, setShowWhy] = useState(false);
  const [subject, setSubject] = useState(item.draft_subject ?? "");
  const [body, setBody] = useState(item.draft_body ?? "");
  const [instruction, setInstruction] = useState("");
  const today = todayIso();
  const person =
    item.contact_id !== null ? data.people.get(item.contact_id) : undefined;
  const email = person?.email_jsonb?.[0]?.email ?? "";
  const company =
    item.company_id !== null ? data.companies.get(item.company_id) : undefined;
  const supplier =
    item.supplier_id !== null
      ? data.suppliers.get(item.supplier_id)
      : undefined;
  const warmth =
    item.contact_id !== null ? data.warmth.get(item.contact_id) : undefined;
  const thread = item.source_message_ids
    .map((id) => data.messages.get(id))
    .find((m) => m?.external_ids?.url);
  const mailbox: Mailbox = item.send_from ?? "marmont";
  const hasDraft = item.draft_body !== null || item.draft_subject !== null;

  const saveDraft = () => {
    if (
      subject === (item.draft_subject ?? "") &&
      body === (item.draft_body ?? "")
    )
      return;
    onUpdate(
      { draft_subject: subject, draft_body: body },
      { kind: "edit_draft" },
    );
  };

  // A reply opens the original thread with the text copied, ready to paste;
  // a new email opens a filled-in compose window in the right mailbox.
  const readyToSend = async () => {
    if (item.kind === "reply" && thread?.external_ids?.url) {
      await navigator.clipboard.writeText(body).catch(() => undefined);
      window.open(thread.external_ids.url, "_blank");
    } else {
      window.open(
        composeUrl(mailbox, data.rules.mailboxes, email, subject, body),
        "_blank",
      );
    }
    onUpdate({
      draft_state: "in_mailbox",
      draft_subject: subject,
      draft_body: body,
    });
  };

  return (
    <div className="space-y-3 rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {person && (
          <span className="font-semibold">
            {`${person.first_name ?? ""} ${person.last_name ?? ""}`.trim()}
          </span>
        )}
        {person?.title && (
          <span className="text-muted-foreground">{person.title}</span>
        )}
        {company && (
          <span className={person ? "" : "font-semibold"}>
            {person ? `· ${company}` : company}
          </span>
        )}
        {warmth && (
          <span
            className={`rounded px-2 py-0.5 text-xs ${WARMTH_STYLES[warmth] ?? ""}`}
          >
            {warmth}
          </span>
        )}
        {supplier && (
          <span className="rounded bg-muted px-2 py-0.5 text-xs">
            {supplier}
          </span>
        )}
        {item.draft_state && (
          <span className="ml-auto text-xs text-muted-foreground">
            {STATE_LABELS[item.draft_state] ?? item.draft_state}
          </span>
        )}
      </div>

      {item.why_now && <p className="text-sm">{item.why_now}</p>}
      {item.reasoning && (
        <button
          type="button"
          className="cursor-pointer text-xs text-muted-foreground underline"
          onClick={() => setShowWhy((v) => !v)}
        >
          {showWhy ? "Hide reasoning" : "Why?"}
        </button>
      )}
      {showWhy && (
        <p className="whitespace-pre-wrap rounded bg-muted p-2 text-xs">
          {item.reasoning}
        </p>
      )}

      {(hasDraft || item.kind !== "supplier_work") && (
        <div className="space-y-2">
          <Input
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            onBlur={saveDraft}
          />
          <Textarea
            rows={6}
            placeholder="No draft yet"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onBlur={saveDraft}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Send from</span>
            <select
              className="h-8 rounded-md border bg-background px-2"
              value={mailbox}
              disabled={saving}
              onChange={(e) =>
                onUpdate(
                  { send_from: e.target.value as Mailbox },
                  { kind: "change_action", note: "sending inbox" },
                )
              }
            >
              <option value="marmont">Marmont</option>
              <option value="personal">Personal Gmail</option>
              <option value="weichert">Weichert Outlook</option>
            </select>
            {email && <span className="text-muted-foreground">to {email}</span>}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {item.draft_state === "proposed" && (
          <Button
            size="sm"
            variant="outline"
            disabled={saving}
            onClick={() =>
              onUpdate({
                draft_state: "approved",
                draft_subject: subject,
                draft_body: body,
              })
            }
          >
            Approve
          </Button>
        )}
        {body && (
          <Button
            size="sm"
            disabled={saving || (!email && item.kind !== "reply")}
            onClick={readyToSend}
          >
            Ready to send
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => onUpdate({ status: "done" })}
        >
          Done
        </Button>
        {[1, 3, 7].map((days) => (
          <Button
            key={days}
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={() =>
              onUpdate(
                { status: "snoozed", snoozed_until: addDays(today, days) },
                { kind: "snooze", note: `${days} days` },
              )
            }
          >
            Snooze {days === 7 ? "a week" : `${days}d`}
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={() => onUpdate({ status: "skipped" }, { kind: "skip" })}
        >
          Skip
        </Button>
        {!item.is_main_task && item.area !== "outreach" && (
          <Button
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={onMakeMain}
          >
            Make main task
          </Button>
        )}
      </div>

      <div className="flex gap-2">
        <Input
          placeholder="Change it: e.g. defer to Monday, or draft a supplier email instead"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={saving || !instruction.trim()}
          onClick={() => {
            onUpdate(
              {
                pending_instruction: instruction.trim(),
                pending_since: new Date().toISOString(),
              },
              { kind: "change_action", note: instruction.trim() },
            );
            setInstruction("");
          }}
        >
          Send to Claude
        </Button>
      </div>
      {item.pending_instruction && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Awaiting processing (next run{" "}
          {nextRun(data.rules.briefSchedule, new Date())}): "
          {item.pending_instruction}"
        </p>
      )}
    </div>
  );
};
