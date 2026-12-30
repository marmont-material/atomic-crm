import { describe, expect, it } from "vitest";
import { brandLevel, effectiveLevel } from "./levels";

const TODAY = new Date("2026-12-30T12:00:00Z");

describe("effectiveLevel", () => {
  it("keeps an engaged person engaged when they replied recently", () => {
    expect(effectiveLevel("engaged", "2026-10-01T00:00:00Z", 9, TODAY)).toEqual(
      {
        level: "engaged",
        stale: false,
      },
    );
  });

  it("drops an engaged person to qualified and marks them stale after 9 months without a reply", () => {
    expect(effectiveLevel("engaged", "2026-02-01T00:00:00Z", 9, TODAY)).toEqual(
      {
        level: "qualified",
        stale: true,
      },
    );
  });

  it("treats a missing level as lead", () => {
    expect(effectiveLevel(null, null, 9, TODAY).level).toBe("lead");
  });
});

describe("brandLevel", () => {
  it("takes the highest level among the brand's people", () => {
    expect(
      brandLevel([
        { level: "blind", stale: false },
        { level: "engaged", stale: false },
      ]).level,
    ).toBe("engaged");
  });

  it("shows a brand as previously engaged when its best person went stale", () => {
    expect(brandLevel([{ level: "qualified", stale: true }])).toEqual({
      level: "qualified",
      stale: true,
    });
  });

  it("counts a brand with nobody as blind", () => {
    expect(brandLevel([]).level).toBe("blind");
  });
});

import { peopleToChange } from "./setBrandLevel";

describe("peopleToChange", () => {
  const people = [
    { id: 1, level: "lead" as const },
    { id: 2, level: "qualified" as const },
  ];

  it("moves the brand's warmest person up when the brand is dragged up", () => {
    expect(peopleToChange(people, "engaged")).toEqual([2]);
  });

  it("brings everyone above the new level down when the brand is dragged down", () => {
    expect(peopleToChange(people, "blind")).toEqual([1, 2]);
  });

  it("changes nobody at a brand with no contacts", () => {
    expect(peopleToChange([], "engaged")).toEqual([]);
  });
});
