import { describe, expect, it } from "vitest";
import {
  buildTodayView,
  composeUrl,
  nextRun,
  sweepHealth,
  type WorkItem,
} from "./todayLogic";

const TODAY = "2026-12-11";
let nextId = 1;
const item = (over: Partial<WorkItem>): WorkItem => ({
  id: nextId++,
  kind: "chase",
  area: "must_do",
  band: 3,
  title: "Item",
  why_now: null,
  is_main_task: false,
  contact_id: null,
  company_id: null,
  supplier_id: null,
  batch_key: null,
  send_from: null,
  writer: "claude",
  due_on: TODAY,
  draft_state: null,
  draft_subject: null,
  draft_body: null,
  reasoning: null,
  source_message_ids: [],
  pending_instruction: null,
  pending_since: null,
  status: "open",
  snoozed_until: null,
  ...over,
});

describe("buildTodayView", () => {
  it("puts supplier replies in their own section, apart from other supplier work", () => {
    const reply = item({
      area: "supplier",
      kind: "reply",
      band: 3,
      title: "Sky replied",
    });
    const work = item({
      area: "supplier",
      kind: "review",
      band: 1,
      title: "Check offer",
    });

    const view = buildTodayView([work, reply], TODAY, 3);

    expect(view.supplierReplies.map((l) => l.items[0].title)).toEqual([
      "Sky replied",
    ]);
    expect(view.supplierWork.map((l) => l.items[0].title)).toEqual([
      "Check offer",
    ]);
  });

  it("picks the marked main task, otherwise the top band 1 or 2 substantial item", () => {
    const doc = item({
      area: "supplier",
      kind: "supplier_work",
      band: 1,
      title: "Flytec strategy doc",
    });
    const chase = item({ band: 1, title: "Chase" });

    expect(buildTodayView([chase, doc], TODAY, 3).mainTask?.title).toBe(
      "Flytec strategy doc",
    );

    const marked = item({ band: 4, title: "Chosen", is_main_task: true });
    expect(buildTodayView([chase, doc, marked], TODAY, 3).mainTask?.title).toBe(
      "Chosen",
    );
  });

  it("never lets outreach become the main task", () => {
    const outreach = item({ area: "outreach", kind: "first_email", band: 1 });

    expect(buildTodayView([outreach], TODAY, 3).mainTask).toBeNull();
  });

  it("offers only the set number of outreach lines and moves the rest to Later", () => {
    const emails = [1, 2, 3, 4].map((n) =>
      item({
        area: "outreach",
        kind: "first_email",
        band: 6,
        title: `Brand ${n}`,
      }),
    );

    const view = buildTodayView(emails, TODAY, 3);

    expect(view.outreach).toHaveLength(3);
    expect(view.later.map((l) => l.items[0].title)).toEqual(["Brand 4"]);
  });

  it("shows near-identical emails as one line", () => {
    const a = item({
      area: "outreach",
      kind: "first_email",
      band: 6,
      batch_key: "unitex-pack",
    });
    const b = item({
      area: "outreach",
      kind: "first_email",
      band: 6,
      batch_key: "unitex-pack",
    });

    const view = buildTodayView([a, b], TODAY, 3);

    expect(view.outreach).toHaveLength(1);
    expect(view.outreach[0].items).toHaveLength(2);
  });

  it("hides snoozed and future items until their day, and drops finished ones", () => {
    const snoozed = item({
      status: "snoozed",
      snoozed_until: "2026-12-14",
      title: "Snoozed",
    });
    const woke = item({
      status: "snoozed",
      snoozed_until: TODAY,
      title: "Woke",
    });
    const done = item({ status: "done", title: "Done" });
    const future = item({ due_on: "2026-12-20", title: "Future" });

    const view = buildTodayView([snoozed, woke, done, future], TODAY, 3);

    expect(view.mustDo.map((l) => l.items[0].title)).toEqual(["Woke"]);
    expect(view.later.map((l) => l.items[0].title)).toEqual(["Future"]);
  });

  it("orders by band, then due date", () => {
    const late = item({ band: 3, due_on: "2026-12-01", title: "Old band 3" });
    const urgent = item({ band: 2, due_on: TODAY, title: "Band 2" });

    const view = buildTodayView([late, urgent], TODAY, 3);

    expect(view.mustDo.map((l) => l.items[0].title)).toEqual([
      "Band 2",
      "Old band 3",
    ]);
  });
});

describe("sweepHealth", () => {
  it("turns a source red when its last good run is more than a working day old", () => {
    const now = new Date("2026-12-14T09:00:00Z"); // Monday
    const runs = [
      {
        source: "marmont",
        started_at: "2026-12-11T07:41:00Z",
        finished_at: "2026-12-11T07:50:00Z",
        status: "ok" as const,
      },
      {
        source: "personal",
        started_at: "2026-12-10T07:41:00Z",
        finished_at: null,
        status: "ok" as const,
      },
      {
        source: "calendar",
        started_at: "2026-12-14T07:41:00Z",
        finished_at: null,
        status: "failed" as const,
      },
    ];

    const health = Object.fromEntries(
      sweepHealth(runs, now, 1).map((h) => [h.source, h.stale]),
    );

    expect(health.marmont).toBe(false); // Friday to Monday is one working day
    expect(health.personal).toBe(true);
    expect(health.calendar).toBe(true); // failed runs do not count
  });
});

describe("composeUrl", () => {
  const addresses = {
    marmont: "bradley@marmontmaterial.com",
    personal: "bradley.rose.uk@gmail.com",
    weichert: "bradley@weichert.global",
  };

  it("opens Gmail compose in the chosen Google account", () => {
    const url = composeUrl(
      "personal",
      addresses,
      "a@b.com",
      "Hi & bye",
      "Line 1\nLine 2",
    );

    expect(url).toContain("authuser=bradley.rose.uk%40gmail.com");
    expect(url).toContain("su=Hi%20%26%20bye");
    expect(url).toContain("body=Line%201%0ALine%202");
  });

  it("opens Outlook on the web for the Weichert mailbox", () => {
    expect(composeUrl("weichert", addresses, "a@b.com", "S", "B")).toMatch(
      /^https:\/\/outlook\.office\.com\/mail\/deeplink\/compose\?to=a%40b\.com/,
    );
  });
});

describe("nextRun", () => {
  it("names the next brief run today, or the first one on the next working day", () => {
    expect(nextRun(["07:41", "13:41"], new Date("2026-12-11T10:00:00Z"))).toBe(
      "13:41",
    );
    expect(nextRun(["07:41", "13:41"], new Date("2026-12-11T16:00:00Z"))).toBe(
      "07:41 next working day",
    );
  });
});
