import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabaseClient } from "../providers/supabase/supabase";

export type LogEntry = {
  id: number;
  kind: string;
  note: string;
  happened_on: string;
};

const KINDS: Record<string, string> = {
  call: "Call",
  meeting: "Meeting",
  note: "Note",
};

interface LogBoxProps {
  companyId: number;
  entries: LogEntry[];
  people: { id: number; name: string }[];
  onSaved: () => void;
}

const fmt = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// For what happens away from email: a call, a meeting, a promise to chase.
// A chase date becomes a commitment, which Today picks up.
export const LogBox = ({
  companyId,
  entries,
  people,
  onSaved,
}: LogBoxProps) => {
  const [kind, setKind] = useState("call");
  const [note, setNote] = useState("");
  const [person, setPerson] = useState("");
  const [chase, setChase] = useState("");
  const [message, setMessage] = useState("");

  const save = async () => {
    if (!note.trim()) {
      setMessage("Write what happened first");
      return;
    }
    const supabase = getSupabaseClient();
    try {
      const contactId = person ? Number(person) : null;
      const { error } = await supabase.from("work_log").insert({
        company_id: companyId,
        contact_id: contactId,
        kind,
        note: note.trim(),
        happened_on: new Date().toISOString().slice(0, 10),
      });
      if (error) throw new Error(error.message);
      if (chase) {
        const { error: chaseError } = await supabase
          .from("commitments")
          .insert({
            title: `Chase: ${note.trim()}`,
            direction: "we_owe",
            band: 2,
            company_id: companyId,
            contact_id: contactId,
            due_on: chase,
            status: "open",
          });
        if (chaseError) throw new Error(chaseError.message);
      }
      setNote("");
      setChase("");
      setPerson("");
      setMessage(chase ? `Logged. Chase set for ${fmt(chase)}.` : "Logged.");
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save");
    }
  };

  return (
    <section className="space-y-2 rounded-xl border p-3">
      <h3 className="font-medium">Log a call, meeting or note</h3>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="What kind"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          {Object.entries(KINDS).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <Input
          aria-label="What happened"
          aria-describedby="log-message"
          placeholder="e.g. Spoke to Mary, wants offers after the holidays"
          className="min-w-64 flex-1"
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setMessage("");
          }}
        />
        <select
          aria-label="With whom"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={person}
          onChange={(e) => setPerson(e.target.value)}
        >
          <option value="">With whom (optional)</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm text-muted-foreground">
          Chase on
          <Input
            type="date"
            className="w-40"
            value={chase}
            onChange={(e) => setChase(e.target.value)}
          />
        </label>
        <Button variant="outline" onClick={save}>
          Log it
        </Button>
      </div>
      <p
        id="log-message"
        aria-live="polite"
        aria-atomic="true"
        className="text-sm text-muted-foreground"
      >
        {message}
      </p>
      {entries.length > 0 && (
        <div className="divide-y">
          {entries.slice(0, 5).map((e) => (
            <div key={e.id} className="flex gap-3 py-1 text-sm">
              <span className="w-20 shrink-0 text-muted-foreground">
                {fmt(e.happened_on)}
              </span>
              <span className="w-16 shrink-0 text-muted-foreground">
                {KINDS[e.kind] ?? e.kind}
              </span>
              <span className="min-w-0 flex-1">{e.note}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
