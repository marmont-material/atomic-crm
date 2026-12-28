import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Step } from "./Step";
import type { Campaign } from "./campaignsApi";

const MAILBOXES: Record<string, string> = {
  marmont: "Marmont address",
  weichert: "Weichert address",
  personal: "Personal address",
};

const STATUSES: Record<string, string> = {
  planned: "Being built",
  active: "Sending",
  done: "Finished",
  cancelled: "Dropped",
};

interface StepWhatProps {
  campaign: Campaign;
  suppliers: { id: number; name: string }[];
  onSave: (changes: Partial<Campaign>) => void;
}

export const StepWhat = ({ campaign, suppliers, onSave }: StepWhatProps) => {
  const [name, setName] = useState(campaign.name);
  const [notes, setNotes] = useState(campaign.notes ?? "");
  const [error, setError] = useState("");
  const select = "h-9 w-full rounded-md border bg-background px-2 text-sm";

  return (
    <Step number={1} title="What is it about?">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Name</span>
          <Input
            value={name}
            aria-describedby="campaign-name-error"
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            onBlur={() =>
              name.trim()
                ? onSave({ name: name.trim() })
                : setError("The campaign needs a name")
            }
          />
          <span
            id="campaign-name-error"
            aria-live="polite"
            className="text-xs text-red-600"
          >
            {error}
          </span>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Supplier</span>
          <select
            className={select}
            value={campaign.supplier_id ?? ""}
            onChange={(e) =>
              onSave({
                supplier_id: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">None or several</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Sent from</span>
          <select
            className={select}
            value={campaign.mailbox ?? "marmont"}
            onChange={(e) => onSave({ mailbox: e.target.value })}
          >
            {Object.entries(MAILBOXES).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Where it's at</span>
          <select
            className={select}
            value={campaign.status}
            onChange={(e) => onSave({ status: e.target.value })}
          >
            {Object.entries(STATUSES).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">
          The product or news, in your words
        </span>
        <Textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => onSave({ notes: notes || null })}
        />
      </label>
    </Step>
  );
};
