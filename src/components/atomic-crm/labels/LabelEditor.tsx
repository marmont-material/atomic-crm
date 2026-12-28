import { useCallback, useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  attachLabel,
  confirmLabel,
  detachLabel,
  findOrCreateLabel,
  loadAttached,
  loadLabels,
  type AttachedLabel,
  type Label,
  type LabelOwner,
} from "./labelsApi";

interface LabelChipProps {
  name: string;
  guess: boolean;
  inherited?: boolean;
  onConfirm?: () => void;
  onRemove?: () => void;
}

// Solid = Bradley's or confirmed. Hollow (outline only) = Claude's guess, not yet confirmed.
export const LabelChip = ({
  name,
  guess,
  inherited,
  onConfirm,
  onRemove,
}: LabelChipProps) => (
  <span
    className={
      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs " +
      (guess
        ? "border border-dashed border-sky-600 text-sky-700 dark:text-sky-300"
        : inherited
          ? "bg-muted text-muted-foreground"
          : "bg-sky-100 text-sky-900 dark:bg-sky-900 dark:text-sky-100")
    }
  >
    {guess && onConfirm ? (
      <button
        type="button"
        onClick={onConfirm}
        title="Claude's guess: click to confirm"
      >
        {name}?
      </button>
    ) : (
      name
    )}
    {onRemove && (
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`}>
        <X className="h-3 w-3" />
      </button>
    )}
  </span>
);

interface LabelEditorProps {
  owner: LabelOwner;
  id: number;
  inherited?: AttachedLabel[];
  onChange?: () => void;
}

export const LabelEditor = ({
  owner,
  id,
  inherited = [],
  onChange,
}: LabelEditorProps) => {
  const [labels, setLabels] = useState<Label[]>([]);
  const [attached, setAttached] = useState<AttachedLabel[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const listId = useId();

  const reload = useCallback(async () => {
    try {
      const [all, mine] = await Promise.all([
        loadLabels(),
        loadAttached(owner, id),
      ]);
      setLabels(all.labels);
      setAttached(mine);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load labels");
    }
  }, [owner, id]);

  useEffect(() => {
    reload();
  }, [reload]);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError("");
      await reload();
      onChange?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  const add = () =>
    run(async () => {
      const label = await findOrCreateLabel(text, labels);
      await attachLabel(owner, id, label.id);
      setText("");
    });

  const nameOf = (labelId: number) =>
    labels.find((l) => l.id === labelId)?.name ?? "…";
  const mineIds = new Set(attached.map((a) => a.label_id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {attached.map((a) => (
          <LabelChip
            key={a.label_id}
            name={nameOf(a.label_id)}
            guess={!a.confirmed}
            onConfirm={() => run(() => confirmLabel(owner, id, a.label_id))}
            onRemove={() => run(() => detachLabel(owner, id, a.label_id))}
          />
        ))}
        {inherited
          .filter((a) => !mineIds.has(a.label_id))
          .map((a) => (
            <LabelChip
              key={`c${a.label_id}`}
              name={nameOf(a.label_id)}
              guess={false}
              inherited
            />
          ))}
        {attached.length === 0 && inherited.length === 0 && (
          <span className="text-xs text-muted-foreground">No labels yet</span>
        )}
      </div>
      <Input
        value={text}
        list={listId}
        placeholder="Add a label, e.g. running, knitting"
        aria-describedby={`${listId}-error`}
        onChange={(e) => {
          setText(e.target.value);
          setError("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
        className="h-8 text-xs"
      />
      <datalist id={listId}>
        {labels.map((l) => (
          <option key={l.id} value={l.name} />
        ))}
      </datalist>
      <p
        id={`${listId}-error`}
        aria-live="polite"
        className="text-xs text-red-600"
      >
        {error}
      </p>
    </div>
  );
};
