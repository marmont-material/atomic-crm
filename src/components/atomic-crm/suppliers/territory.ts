// Supplier territories are stored as short codes. These turn them into the
// country names used on companies, so a campaign can default to a supplier's remit.

export const EUROPE = [
  "Albania",
  "Andorra",
  "Austria",
  "Belgium",
  "Bosnia and Herzegovina",
  "Bulgaria",
  "Croatia",
  "Cyprus",
  "Czech Republic",
  "Czechia",
  "Denmark",
  "Estonia",
  "Finland",
  "France",
  "Germany",
  "Greece",
  "Hungary",
  "Iceland",
  "Italy",
  "Kosovo",
  "Latvia",
  "Liechtenstein",
  "Lithuania",
  "Luxembourg",
  "Malta",
  "Moldova",
  "Monaco",
  "Montenegro",
  "Netherlands",
  "North Macedonia",
  "Norway",
  "Poland",
  "Portugal",
  "Romania",
  "San Marino",
  "Serbia",
  "Slovakia",
  "Slovenia",
  "Spain",
  "Sweden",
  "Switzerland",
  "Ukraine",
];

export const TERRITORY_CODES: Record<
  string,
  { label: string; countries: string[] | null }
> = {
  UK: { label: "United Kingdom", countries: ["United Kingdom"] },
  IE: { label: "Ireland", countries: ["Ireland"] },
  EUROPE: { label: "Rest of Europe", countries: EUROPE },
  DACH: {
    label: "Germany, Austria, Switzerland",
    countries: ["Germany", "Austria", "Switzerland"],
  },
  ALL: { label: "Anywhere", countries: null },
};

// null means no limit: the supplier can be offered anywhere.
export const territoryCountries = (
  codes: string[] | null | undefined,
): string[] | null => {
  if (!codes || codes.length === 0 || codes.includes("ALL")) return null;
  return [
    ...new Set(codes.flatMap((c) => TERRITORY_CODES[c]?.countries ?? [c])),
  ];
};

export const territoryLabel = (codes: string[] | null | undefined): string => {
  if (!codes || codes.length === 0) return "Not set";
  return codes.map((c) => TERRITORY_CODES[c]?.label ?? c).join(", ");
};
