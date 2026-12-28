import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Step } from "./Step";
import type { Campaign } from "./campaignsApi";

interface StepMessageProps {
  campaign: Campaign;
  onSave: (changes: Partial<Campaign>) => void;
}

export const StepMessage = ({ campaign, onSave }: StepMessageProps) => {
  const [subject, setSubject] = useState(campaign.base_subject ?? "");
  const [body, setBody] = useState(campaign.base_body ?? "");
  return (
    <Step
      number={4}
      title="The message"
      hint="Write or paste the base email. {first_name} and {brand} are filled in for each person. Each draft can then be edited, or Claude can write a distinct version per brand."
    >
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">Subject</span>
        <Input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          onBlur={() => onSave({ base_subject: subject || null })}
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">Email</span>
        <Textarea
          rows={8}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onBlur={() => onSave({ base_body: body || null })}
        />
      </label>
    </Step>
  );
};
