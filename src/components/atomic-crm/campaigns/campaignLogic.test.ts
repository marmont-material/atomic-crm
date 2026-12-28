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

  it("never lets a hand tick bring back a bounced or guessed address", () => {
    const audience = { ...DEFAULT_AUDIENCE, hand_in: [1, 2] };
    const people = [
      person(1, 1, { status: "bounced" }),
      person(2, 1, { trust: "guessed" }),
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

  it("lets a hand tick bring back someone cut by a switchable filter", () => {
    const audience = { ...DEFAULT_AUDIENCE, hand_in: [1] };
    const [v] = judgePeople(
      [person(1, 1, { warmth: "warm" })],
      map([company(1)]),
      audience,
      30,
      TODAY,
    );
    expect(v.in).toBe(true);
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
