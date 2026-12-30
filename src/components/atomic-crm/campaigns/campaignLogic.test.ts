import { describe, expect, it } from "vitest";
import {
  DEFAULT_AUDIENCE,
  fillDraft,
  judgePeople,
  leftOutBrands,
  morePeople,
  pickMainPeople,
  similarBrands,
  type CampaignCompany,
  type CampaignPerson,
} from "./campaignLogic";

const TODAY = new Date("2026-12-28T10:00:00Z");

const company = (
  id: number,
  extra: Partial<CampaignCompany> = {},
): CampaignCompany => ({
  id,
  name: `Brand ${id}`,
  country: "United Kingdom",
  company_type: "brand",
  dishang: null,
  labels: [],
  ...extra,
});

const person = (
  id: number,
  company_id: number,
  extra: Partial<CampaignPerson> = {},
): CampaignPerson => ({
  id,
  level: "lead",
  last_reply_at: null,
  name: `Person ${id}`,
  title: null,
  company_id,
  email: `p${id}@x.com`,
  warmth: "blind",
  status: "active",
  trust: "confirmed",
  own_labels_only: false,
  labels: [],
  last_sent_at: null,
  ...extra,
});

const link = (label_id: number) => ({
  label_id,
  confirmed: true,
  source: "bradley",
});
const map = (list: CampaignCompany[]) => new Map(list.map((c) => [c.id, c]));

describe("judgePeople", () => {
  it("keeps everyone in when no filters are set", () => {
    const verdicts = judgePeople(
      [person(1, 1)],
      map([company(1)]),
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(verdicts[0].in).toBe(true);
  });

  it("removes someone when any switched-on filter removes them, and says why", () => {
    const companies = map([
      company(1, { country: "Germany", dishang: "dishang" }),
    ]);
    const audience = {
      ...DEFAULT_AUDIENCE,
      countries: ["United Kingdom"],
      cut_dishang: false,
    };
    const [v] = judgePeople([person(1, 1)], companies, audience, 30, TODAY);
    expect(v.in).toBe(false);
    expect(v.reasons).toEqual(["Outside United Kingdom"]);
  });

  it("never lets a hand tick bring back a bounced address or someone with no email", () => {
    const audience = { ...DEFAULT_AUDIENCE, hand_in: [1, 2] };
    const people = [
      person(1, 1, { status: "bounced" }),
      person(2, 1, { email: null }),
    ];
    const verdicts = judgePeople(
      people,
      map([company(1)]),
      audience,
      30,
      TODAY,
    );
    expect(verdicts.map((v) => v.in)).toEqual([false, false]);
    expect(verdicts.every((v) => v.locked)).toBe(true);
  });

  it("includes blind contacts with guessed addresses", () => {
    const [v] = judgePeople(
      [person(1, 1, { level: "blind", trust: "guessed" })],
      map([company(1)]),
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(v.in).toBe(true);
  });

  it("leaves engaged contacts out by default, and a hand tick brings one back", () => {
    const people = [
      person(1, 1, { level: "engaged", last_reply_at: "2026-12-01T00:00:00Z" }),
    ];
    const [out] = judgePeople(
      people,
      map([company(1)]),
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(out.reasons).toEqual(["Engaged"]);
    const [back] = judgePeople(
      people,
      map([company(1)]),
      { ...DEFAULT_AUDIENCE, hand_in: [1] },
      30,
      TODAY,
    );
    expect(back.in).toBe(true);
  });

  it("treats an engaged contact with no reply for 9 months as previously engaged and lets them in", () => {
    const people = [
      person(1, 1, { level: "engaged", last_reply_at: "2026-01-01T00:00:00Z" }),
    ];
    const [v] = judgePeople(
      people,
      map([company(1)]),
      DEFAULT_AUDIENCE,
      30,
      TODAY,
      { staleMonths: 9 },
    );
    expect(v.in).toBe(true);
    expect(v.notes).toContain("Previously engaged");
  });

  it("locks out a brand ringfenced for the campaign's supplier, and holds back one on hold", () => {
    const rules = new Map([
      [1, { rule: "protected", supplier: "Supplier A" }],
      [2, { rule: "restricted_pending", supplier: "Supplier A" }],
    ]);
    const verdicts = judgePeople(
      [person(1, 1), person(2, 2)],
      map([company(1), company(2)]),
      { ...DEFAULT_AUDIENCE, hand_in: [1] },
      30,
      TODAY,
      { rules },
    );
    expect(verdicts[0]).toMatchObject({
      in: false,
      locked: true,
      reasons: ["Ringfenced for Supplier A"],
    });
    expect(verdicts[1]).toMatchObject({
      in: false,
      locked: false,
      reasons: ["On hold for Supplier A"],
    });
  });

  it("holds back someone emailed recently and keeps someone emailed long ago", () => {
    const people = [
      person(1, 1, { last_sent_at: "2026-12-20T10:00:00Z" }),
      person(2, 1, { last_sent_at: "2026-10-01T10:00:00Z" }),
    ];
    const verdicts = judgePeople(
      people,
      map([company(1)]),
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(verdicts[0].reasons).toEqual(["Emailed 8 days ago"]);
    expect(verdicts[1].in).toBe(true);
  });

  it("keeps someone in when their country is missing, marked unknown", () => {
    const audience = { ...DEFAULT_AUDIENCE, countries: ["United Kingdom"] };
    const [v] = judgePeople(
      [person(1, 1)],
      map([company(1, { country: null })]),
      audience,
      30,
      TODAY,
    );
    expect(v.in).toBe(true);
    expect(v.notes).toContain("Country unknown");
  });

  it("matches a specialist on their own label even when the brand lacks it", () => {
    const companies = map([company(1, { labels: [link(10)] })]);
    const audience = { ...DEFAULT_AUDIENCE, labels: [20] };
    const people = [person(1, 1), person(2, 1, { labels: [link(20)] })];
    const verdicts = judgePeople(people, companies, audience, 30, TODAY);
    expect(verdicts.map((v) => v.in)).toEqual([false, true]);
  });

  it("uses only the person's labels when they have their own instead", () => {
    const companies = map([company(1, { labels: [link(10)] })]);
    const audience = { ...DEFAULT_AUDIENCE, labels: [10] };
    const p = person(1, 1, { own_labels_only: true, labels: [link(20)] });
    const [v] = judgePeople([p], companies, audience, 30, TODAY);
    expect(v.in).toBe(false);
  });
});

describe("pickMainPeople", () => {
  it("picks one person per brand, preferring a confirmed email", () => {
    const people = [person(1, 1, { trust: "unconfirmed" }), person(2, 1)];
    const companies = map([company(1)]);
    const verdicts = judgePeople(
      people,
      companies,
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(
      pickMainPeople(verdicts, companies, DEFAULT_AUDIENCE).map(
        (v) => v.person.id,
      ),
    ).toEqual([2]);
  });
});

describe("second pass", () => {
  it("offers other people at the chosen brands", () => {
    const companies = map([company(1), company(2)]);
    const verdicts = judgePeople(
      [person(1, 1), person(2, 1), person(3, 2)],
      companies,
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(morePeople(verdicts, new Set([1])).map((v) => v.person.id)).toEqual([
      2,
    ]);
  });

  it("offers brands that share a label with a chosen brand", () => {
    const companies = map([
      company(1, { labels: [link(10)] }),
      company(2, { labels: [link(10)] }),
      company(3, { labels: [link(30)] }),
    ]);
    expect(
      similarBrands(companies, new Set([1])).map((s) => s.company.id),
    ).toEqual([2]);
  });
});

describe("leftOutBrands", () => {
  it("lists brands with nobody in, including brands with no contacts", () => {
    const companies = map([company(1), company(2)]);
    const verdicts = judgePeople(
      [person(1, 1, { status: "left" })],
      companies,
      DEFAULT_AUDIENCE,
      30,
      TODAY,
    );
    expect(leftOutBrands(verdicts, companies).map((r) => r.reason)).toEqual([
      "Left the company",
      "No contacts",
    ]);
  });
});

describe("fillDraft", () => {
  it("puts the first name and brand into the base email", () => {
    expect(
      fillDraft(
        "Hi {first_name}, at {brand}",
        person(1, 1, { name: "Ann Lee" }),
        "Rab",
      ),
    ).toBe("Hi Ann, at Rab");
  });
});
