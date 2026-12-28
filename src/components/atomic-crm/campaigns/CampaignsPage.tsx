import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createCampaign, listCampaigns, type Campaign } from "./campaignsApi";

const STATUS: Record<string, string> = {
  planned: "Being built",
  active: "Sending",
  done: "Finished",
  cancelled: "Dropped",
};

// Outreach home: the campaigns. Engagement only: getting brands interested in
// a product, launch or news. Follow-ups with engaged brands live on Today.
export const CampaignsPage = () => {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    listCampaigns()
      .then(setCampaigns)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Could not load"),
      );
  }, []);

  const create = async () => {
    if (!name.trim()) {
      setError("Give the campaign a name first");
      return;
    }
    try {
      const campaign = await createCampaign(name);
      navigate(`/outreach/${campaign.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Outreach</h1>
        <p className="text-sm text-muted-foreground">
          Campaigns: getting brands interested in a product, launch or news.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border p-4">
        <Input
          aria-label="New campaign name"
          aria-describedby="new-campaign-error"
          placeholder="New campaign, e.g. Wellness knit for athleisure"
          className="max-w-md"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && create()}
        />
        <Button onClick={create}>
          <Plus className="h-4 w-4" /> Start campaign
        </Button>
        <p
          id="new-campaign-error"
          aria-live="polite"
          className="w-full text-sm text-red-600"
        >
          {error}
        </p>
      </div>

      {campaigns === null && !error && (
        <p className="text-muted-foreground">Loading...</p>
      )}
      {campaigns?.length === 0 && (
        <p className="text-muted-foreground">
          No campaigns yet. Start one above.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {campaigns?.map((c) => (
          <Link
            key={c.id}
            to={`/outreach/${c.id}`}
            className="rounded-xl border p-4 transition-colors hover:bg-muted"
          >
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-muted-foreground" />
              <span className="text-lg font-medium">{c.name}</span>
            </div>
            <div className="mt-1 text-sm text-muted-foreground">
              {STATUS[c.status] ?? c.status} · started{" "}
              {new Date(c.created_at).toLocaleDateString("en-GB")}
            </div>
          </Link>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        <Link to="/outreach/old" className="underline">
          Older send list and chase tools
        </Link>
      </p>
    </div>
  );
};

CampaignsPage.path = "/outreach";
