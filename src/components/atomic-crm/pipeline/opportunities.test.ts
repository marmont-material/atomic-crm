import { describe, expect, it } from "vitest";
import {
  programmeNext,
  programmeStage,
  type Line,
  type Programme,
  type Stage,
} from "./opportunities";

const stages: Stage[] = [
  { code: "enquiry", label: "Enquiry", sort_order: 0, is_terminal: false },
  {
    code: "samples_sent",
    label: "Samples sent",
    sort_order: 2,
    is_terminal: false,
  },
  {
    code: "development",
    label: "Development",
    sort_order: 5,
    is_terminal: false,
  },
  { code: "dropped", label: "Dropped", sort_order: 9, is_terminal: true },
];

const line = (stage_code: string, extra: Partial<Line> = {}): Line => ({
  id: Math.random(),
  enquiry_id: 1,
  what: "Fabric",
  kind: "product",
  supplier_id: null,
  supplier_name: null,
  stage_code,
  next_step: null,
  next_due: null,
  size_note: null,
  notes: null,
  ...extra,
});

const programme = (
  lines: Line[],
  extra: Partial<Programme> = {},
): Programme => ({
  id: 1,
  company_id: 1,
  company_name: "Brand",
  for_company_id: null,
  for_company_name: null,
  name: "AW27 interlocks",
  season: "AW27",
  status: "open",
  next_step: null,
  next_due: null,
  notes: null,
  external_link: null,
  people: [],
  lines,
  ...extra,
});

describe("programmeStage", () => {
  it("is at enquiry before it has any lines", () => {
    expect(programmeStage(programme([]), stages)).toBe("enquiry");
  });

  it("follows the most advanced line, ignoring dropped ones", () => {
    const p = programme([
      line("samples_sent"),
      line("development"),
      line("dropped"),
    ]);
    expect(programmeStage(p, stages)).toBe("development");
  });

  it("is dropped when every line is dropped", () => {
    expect(programmeStage(programme([line("dropped")]), stages)).toBe(
      "dropped",
    );
  });
});

describe("programmeNext", () => {
  it("picks the earliest dated next step across the opportunity and its lines", () => {
    const p = programme(
      [
        line("samples_sent", {
          next_step: "Chase feedback",
          next_due: "2027-01-05",
        }),
      ],
      {
        next_step: "Send offers",
        next_due: "2027-01-10",
      },
    );
    expect(programmeNext(p)).toEqual({
      step: "Chase feedback",
      due: "2027-01-05",
    });
  });

  it("has nothing when no next step is set anywhere", () => {
    expect(programmeNext(programme([line("enquiry")]))).toEqual({
      step: null,
      due: null,
    });
  });
});
