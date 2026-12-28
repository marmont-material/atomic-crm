import { useCallback, useEffect, useState } from "react";
import { useRecordContext } from "ra-core";
import { getSupabaseClient } from "../providers/supabase/supabase";
import type { Company, Contact } from "../types";
import { LabelEditor } from "./LabelEditor";
import {
  loadAttached,
  setOwnLabelsOnly,
  type AttachedLabel,
} from "./labelsApi";

export const CompanyLabels = () => {
  const record = useRecordContext<Company>();
  if (!record?.id) return null;
  return <LabelEditor owner="company" id={Number(record.id)} />;
};

export const ContactLabels = () => {
  const record = useRecordContext<Contact>();
  const [inherited, setInherited] = useState<AttachedLabel[]>([]);
  const [ownOnly, setOwnOnly] = useState(false);
  const [error, setError] = useState("");
  const contactId = Number(record?.id);
  const companyId = record?.company_id ? Number(record.company_id) : null;

  const load = useCallback(async () => {
    if (!contactId) return;
    try {
      const profile = await getSupabaseClient()
        .from("contact_profiles")
        .select("own_labels_only")
        .eq("contact_id", contactId)
        .maybeSingle();
      setOwnOnly(Boolean(profile.data?.own_labels_only));
      setInherited(companyId ? await loadAttached("company", companyId) : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, [contactId, companyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!contactId) return null;

  const toggle = async () => {
    try {
      await setOwnLabelsOnly(contactId, !ownOnly);
      setOwnOnly(!ownOnly);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  return (
    <div className="space-y-2">
      <LabelEditor
        owner="contact"
        id={contactId}
        inherited={ownOnly ? [] : inherited}
      />
      {companyId && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={ownOnly} onChange={toggle} />
          Use only this person's labels, not the company's
        </label>
      )}
      <p aria-live="polite" className="text-xs text-red-600">
        {error}
      </p>
    </div>
  );
};
