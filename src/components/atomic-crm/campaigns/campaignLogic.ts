import { effectiveLevel, LEVEL_LABELS, type Level } from "../levels/levels";

// Who gets a campaign. Pure functions, no data access.
//
// Rules agreed with Bradley (Dec 2026):
// - Start big and narrow down: type, country and labels pick who is in.
// - If any switched-on filter removes someone, they are out, and the reason is shown.
// - Always out, cannot be switched off: left, bounced, do not email, personal
//   address held, no email, ringfenced for the campaign's supplier.
// - Levels (30 Dec): pick which levels get the campaign. Blind contacts can be
//   emailed. Engaged contacts are out by default: they get a different kind of mail.
// - Switchable, on by default: Dishang's accounts, emailed recently, on hold
//   for the campaign's supplier.
// - A hand tick brings one person back in, except for the always-out reasons.
// - Missing data (no type, no country, no labels) keeps the person in, marked.

export type LabelLink = {
  label_id: number;
  confirmed: boolean;
  source: string;
};

export type CampaignCompany = {
  id: number;
  name: string;
  country: string | null;
  company_type: string | null;
  dishang: string | null;
  labels: LabelLink[];
};

export type CampaignPerson = {
  id: number;
  level: string | null;
  last_reply_at: string | null;
  name: string;
  title: string | null;
  company_id: number | null;
  email: string | null;
  warmth: string | null;
  status: string | null;
  trust: string | null;
  own_labels_only: boolean;
  labels: LabelLink[];
  last_sent_at: string | null;
};

export type Audience = {
  types: string[];
  countries: string[];
  labels: number[];
  unlabelled_in: boolean;
  levels: Level[];
  cut_dishang: boolean;
  cut_recent: boolean;
  cut_on_hold: boolean;
  hand_in: number[];
  hand_out: number[];
};

export const DEFAULT_AUDIENCE: Audience = {
  types: [],
  countries: [],
  labels: [],
  unlabelled_in: true,
  levels: ["blind", "lead", "qualified"],
  cut_dishang: true,
  cut_recent: true,
  cut_on_hold: true,
  hand_in: [],
  hand_out: [],
};

export const readAudience = (value: unknown): Audience => ({
  ...DEFAULT_AUDIENCE,
  ...(value && typeof value === "object" ? (value as Partial<Audience>) : {}),
});

export type Verdict = {
  person: CampaignPerson;
  in: boolean;
  reasons: string[];
  locked: boolean;
  notes: string[];
};

export const TYPE_LABELS: Record<string, string> = {
  brand: "Brands",
  agency: "Design and sourcing",
  fabric_mill: "Mills",
  garment_factory: "Garment factories",
  other: "Other",
};

const ALWAYS_OUT: Record<string, string> = {
  left: "Left the company",
  bounced: "Email bounced",
  do_not_email: "Do not email",
  held_freemail: "Personal address (held)",
};

export type SupplierRuleHit = { rule: string; supplier: string };

export type JudgeOptions = {
  staleMonths?: number;
  // Rules for the campaign's supplier, by company id.
  rules?: Map<number, SupplierRuleHit>;
};

export const personLevel = (
  person: CampaignPerson,
  staleMonths = 9,
  today = new Date(),
) => effectiveLevel(person.level, person.last_reply_at, staleMonths, today);

export const effectiveLabels = (
  person: CampaignPerson,
  company: CampaignCompany | undefined,
): number[] => {
  const own = person.labels.map((l) => l.label_id);
  if (person.own_labels_only) return own;
  const fromCompany = company?.labels.map((l) => l.label_id) ?? [];
  return [...new Set([...fromCompany, ...own])];
};

const lockedReason = (person: CampaignPerson): string | null => {
  const status = person.status ?? "active";
  if (ALWAYS_OUT[status]) return ALWAYS_OUT[status];
  if (!person.email || person.trust === "none") return "No email address";
  return null;
};

const daysBetween = (from: string, to: Date) =>
  (to.getTime() - new Date(from).getTime()) / 86_400_000;

const filterReasons = (
  person: CampaignPerson,
  company: CampaignCompany | undefined,
  audience: Audience,
  recentDays: number,
  today: Date,
  options: JudgeOptions,
): { reasons: string[]; notes: string[] } => {
  const reasons: string[] = [];
  const notes: string[] = [];
  const level = personLevel(person, options.staleMonths, today);
  if (!audience.levels.includes(level.level))
    reasons.push(
      level.stale ? "Previously engaged" : LEVEL_LABELS[level.level],
    );
  else if (level.stale) notes.push("Previously engaged");
  const hit = person.company_id
    ? options.rules?.get(person.company_id)
    : undefined;
  if (hit?.rule === "restricted_pending" && audience.cut_on_hold)
    reasons.push(`On hold for ${hit.supplier}`);
  const type = company?.company_type ?? null;
  if (audience.types.length > 0) {
    if (!type) notes.push("Type unknown");
    else if (!audience.types.includes(type))
      reasons.push(
        `Not ${audience.types
          .map((t) => TYPE_LABELS[t] ?? t)
          .join(" or ")
          .toLowerCase()}`,
      );
  }
  const country = company?.country ?? null;
  if (audience.countries.length > 0) {
    if (!country) notes.push("Country unknown");
    else if (!audience.countries.includes(country))
      reasons.push(`Outside ${audience.countries.join(", ")}`);
  }
  if (audience.labels.length > 0) {
    const labels = effectiveLabels(person, company);
    if (labels.length === 0) {
      if (audience.unlabelled_in) notes.push("Not labelled yet");
      else reasons.push("Not labelled yet");
    } else if (!labels.some((id) => audience.labels.includes(id))) {
      reasons.push("Labels don't match");
    }
  }
  if (audience.cut_dishang && company?.dishang === "dishang")
    reasons.push("Dishang's account");
  if (audience.cut_recent && person.last_sent_at) {
    const days = Math.floor(daysBetween(person.last_sent_at, today));
    if (days < recentDays) reasons.push(`Emailed ${days} days ago`);
  }
  return { reasons, notes };
};

export const judgePeople = (
  people: CampaignPerson[],
  companies: Map<number, CampaignCompany>,
  audience: Audience,
  recentDays: number,
  today: Date,
  options: JudgeOptions = {},
): Verdict[] =>
  people.map((person) => {
    const company = person.company_id
      ? companies.get(person.company_id)
      : undefined;
    const hit = person.company_id
      ? options.rules?.get(person.company_id)
      : undefined;
    const locked =
      lockedReason(person) ??
      (hit?.rule === "protected" ? `Ringfenced for ${hit.supplier}` : null);
    if (locked)
      return { person, in: false, reasons: [locked], locked: true, notes: [] };
    const { reasons, notes } = filterReasons(
      person,
      company,
      audience,
      recentDays,
      today,
      options,
    );
    if (audience.hand_out.includes(person.id))
      return {
        person,
        in: false,
        reasons: ["Taken out by hand", ...reasons],
        locked: false,
        notes,
      };
    if (audience.hand_in.includes(person.id))
      return {
        person,
        in: true,
        reasons: [],
        locked: false,
        notes: ["Ticked by hand", ...notes],
      };
    return { person, in: reasons.length === 0, reasons, locked: false, notes };
  });

const TRUST_RANK: Record<string, number> = { confirmed: 0, unconfirmed: 1 };
const LEVEL_RANK: Record<string, number> = {
  engaged: 0,
  qualified: 1,
  lead: 2,
  blind: 3,
};

const labelMatch = (
  v: Verdict,
  companies: Map<number, CampaignCompany>,
  wanted: number[],
) =>
  wanted.length > 0 &&
  effectiveLabels(
    v.person,
    v.person.company_id ? companies.get(v.person.company_id) : undefined,
  ).some((id) => wanted.includes(id));

// One person per brand: a label match first, then the best email, then level.
export const pickMainPeople = (
  verdicts: Verdict[],
  companies: Map<number, CampaignCompany>,
  audience: Audience,
): Verdict[] => {
  const byCompany = new Map<number, Verdict[]>();
  for (const v of verdicts) {
    if (!v.in || !v.person.company_id) continue;
    byCompany.set(v.person.company_id, [
      ...(byCompany.get(v.person.company_id) ?? []),
      v,
    ]);
  }
  const score = (v: Verdict) => [
    audience.hand_in.includes(v.person.id) ? 0 : 1,
    labelMatch(v, companies, audience.labels) ? 0 : 1,
    TRUST_RANK[v.person.trust ?? ""] ?? 2,
    LEVEL_RANK[v.person.level ?? "lead"] ?? 2,
    v.person.id,
  ];
  const better = (a: Verdict, b: Verdict) => {
    const [sa, sb] = [score(a), score(b)];
    for (let i = 0; i < sa.length; i++)
      if (sa[i] !== sb[i]) return sa[i] < sb[i];
    return false;
  };
  const chosen: Verdict[] = [];
  for (const list of byCompany.values()) {
    const handPicked = list.filter((v) =>
      audience.hand_in.includes(v.person.id),
    );
    if (handPicked.length > 1) chosen.push(...handPicked);
    else chosen.push(list.reduce((best, v) => (better(v, best) ? v : best)));
  }
  return chosen.sort((a, b) =>
    companyName(a, companies).localeCompare(companyName(b, companies)),
  );
};

const companyName = (v: Verdict, companies: Map<number, CampaignCompany>) =>
  (v.person.company_id && companies.get(v.person.company_id)?.name) || "";

// Brands with nobody in: one line each, with the reason from their best person.
export const leftOutBrands = (
  verdicts: Verdict[],
  companies: Map<number, CampaignCompany>,
): { company: CampaignCompany; reason: string }[] => {
  const inBrands = new Set(
    verdicts.filter((v) => v.in).map((v) => v.person.company_id),
  );
  const seen = new Map<number, string>();
  for (const v of verdicts) {
    const id = v.person.company_id;
    if (!id || inBrands.has(id)) continue;
    const current = seen.get(id);
    if (!current || (!v.locked && current))
      seen.set(id, v.reasons[0] ?? "Left out");
  }
  for (const company of companies.values())
    if (!inBrands.has(company.id) && !seen.has(company.id))
      seen.set(company.id, "No contacts");
  return [...seen.entries()]
    .map(([id, reason]) => ({ company: companies.get(id)!, reason }))
    .filter((r) => r.company)
    .sort((a, b) => a.company.name.localeCompare(b.company.name));
};

// Second pass: more people at the chosen brands who pass every cut.
export const morePeople = (
  verdicts: Verdict[],
  chosenIds: Set<number>,
): Verdict[] => {
  const brands = new Set(
    verdicts
      .filter((v) => chosenIds.has(v.person.id))
      .map((v) => v.person.company_id),
  );
  return verdicts.filter(
    (v) =>
      !chosenIds.has(v.person.id) && v.in && brands.has(v.person.company_id),
  );
};

// Second pass: brands not in the list that share a label with a chosen brand.
export const similarBrands = (
  companies: Map<number, CampaignCompany>,
  chosenCompanyIds: Set<number>,
): { company: CampaignCompany; shared: number[] }[] => {
  const chosenLabels = new Set<number>();
  for (const id of chosenCompanyIds)
    companies.get(id)?.labels.forEach((l) => chosenLabels.add(l.label_id));
  if (chosenLabels.size === 0) return [];
  const out: { company: CampaignCompany; shared: number[] }[] = [];
  for (const company of companies.values()) {
    if (chosenCompanyIds.has(company.id)) continue;
    const shared = company.labels
      .map((l) => l.label_id)
      .filter((id) => chosenLabels.has(id));
    if (shared.length > 0) out.push({ company, shared });
  }
  return out.sort(
    (a, b) =>
      b.shared.length - a.shared.length ||
      a.company.name.localeCompare(b.company.name),
  );
};

// Fill the base email for one person. {first_name} and {brand} are replaced.
export const fillDraft = (
  text: string,
  person: CampaignPerson,
  brand: string,
) =>
  text
    .replaceAll("{first_name}", person.name.split(" ")[0] || "there")
    .replaceAll("{brand}", brand);

export const mailtoLink = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// Brands where someone is engaged now: go lighter on their colleagues.
export const brandsWithLiveContact = (
  people: CampaignPerson[],
  staleMonths = 9,
  today = new Date(),
): Set<number> =>
  new Set(
    people
      .filter(
        (p) =>
          p.company_id &&
          personLevel(p, staleMonths, today).level === "engaged",
      )
      .map((p) => p.company_id as number),
  );
