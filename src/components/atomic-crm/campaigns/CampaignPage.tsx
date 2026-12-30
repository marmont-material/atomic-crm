import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { territoryCountries } from "../suppliers/territory";
import { readAudience, type Audience } from "./campaignLogic";
import {
  getCampaign,
  listRecipients,
  listSuppliers,
  updateCampaign,
  type Campaign,
  type Recipient,
} from "./campaignsApi";
import { useCampaignData } from "./useCampaignData";
import { StepWhat } from "./StepWhat";
import { StepWho } from "./StepWho";
import { StepSecondPass } from "./StepSecondPass";
import { StepMessage } from "./StepMessage";
import { StepReview } from "./StepReview";

export const CampaignPage = () => {
  const { id } = useParams();
  const campaignId = Number(id);
  const { data, error: dataError } = useCampaignData();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [audience, setAudience] = useState<Audience | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>(
    [],
  );
  const [error, setError] = useState("");

  const loadRecipients = useCallback(async () => {
    try {
      setRecipients(await listRecipients(campaignId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the list");
    }
  }, [campaignId]);

  useEffect(() => {
    Promise.all([getCampaign(campaignId), listSuppliers()])
      .then(([c, s]) => {
        setCampaign(c);
        setAudience(readAudience(c.audience));
        setSuppliers(s);
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Could not load"),
      );
    loadRecipients();
  }, [campaignId, loadRecipients]);

  const save = async (changes: Partial<Campaign>) => {
    if (!campaign) return;
    const next = { ...campaign, ...changes };
    setCampaign(next);
    try {
      await updateCampaign(
        campaignId,
        changes as Parameters<typeof updateCampaign>[1],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
    // Picking a supplier sets the countries to its remit, if none are chosen yet.
    if (changes.supplier_id && audience && audience.countries.length === 0) {
      const supplier = data?.suppliers.find(
        (s) => s.id === changes.supplier_id,
      );
      const countries = territoryCountries(supplier?.territories);
      if (countries) changeAudience({ ...audience, countries });
    }
  };

  const changeAudience = async (next: Audience) => {
    setAudience(next);
    try {
      await updateCampaign(campaignId, { audience: next });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  };

  const shownError = error || dataError;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <Link
        to="/outreach"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> All campaigns
      </Link>
      <p aria-live="polite" className="text-sm text-red-600">
        {shownError}
      </p>
      {(!campaign || !audience || !data) && !shownError && (
        <p className="text-muted-foreground">Loading...</p>
      )}
      {campaign && audience && data && (
        <>
          <h1 className="text-2xl font-semibold">{campaign.name}</h1>
          <StepWhat campaign={campaign} suppliers={suppliers} onSave={save} />
          <StepWho
            campaignId={campaignId}
            supplierId={campaign.supplier_id}
            data={data}
            audience={audience}
            recipients={recipients}
            onAudience={changeAudience}
            onSaved={loadRecipients}
          />
          {recipients.length > 0 && (
            <>
              <StepSecondPass
                campaignId={campaignId}
                supplierId={campaign.supplier_id}
                data={data}
                audience={audience}
                recipients={recipients}
                onSaved={loadRecipients}
              />
              <StepMessage campaign={campaign} onSave={save} />
              <StepReview
                campaign={campaign}
                data={data}
                recipients={recipients}
                onChanged={loadRecipients}
              />
            </>
          )}
        </>
      )}
    </div>
  );
};

CampaignPage.path = "/outreach/:id";
